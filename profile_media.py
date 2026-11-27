import asyncio
import base64
import hashlib
import logging
import os
import re
import time
from typing import Literal
from uuid import uuid4

import aiohttp
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import Column, ForeignKey, String, select

from database import Base, User

logger = logging.getLogger(__name__)
MediaKind = Literal["avatar", "banner"]
MAX_BYTES = 700_000


class ProfileImage(Base):
    __tablename__ = "profile_images"

    user_id = Column(User.id.type, ForeignKey("users.id"), primary_key=True)
    kind = Column(String(10), primary_key=True)
    public_id = Column(String(140), nullable=False)
    url = Column(String(400), nullable=False)


def credentials():
    cloud = os.getenv("CLOUDINARY_CLOUD_NAME", "").strip()
    key = os.getenv("CLOUDINARY_API_KEY", "").strip()
    secret = os.getenv("CLOUDINARY_API_SECRET", "").strip()
    return (cloud, key, secret) if re.fullmatch(r"[a-zA-Z0-9_-]+", cloud) and key and secret else None


async def cloud_request(config, action, fields, file=None):
    cloud, key, secret = config
    params = {**fields, "timestamp": str(int(time.time()))}
    serialized = "&".join(f"{name}={value}" for name, value in sorted(params.items()))
    payload = {**params, "api_key": key, "signature": hashlib.sha256((serialized + secret).encode()).hexdigest()}
    if file is not None:
        payload["file"] = "data:image/jpeg;base64," + base64.b64encode(file).decode("ascii")
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as session:
        async with session.post(f"https://api.cloudinary.com/v1_1/{cloud}/image/{action}", data=payload) as response:
            response.raise_for_status()
            return await response.json()


async def discard(config, public_id):
    try:
        await cloud_request(config, "destroy", {"public_id": public_id, "invalidate": "true"})
    except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
        logger.warning("Could not remove replaced profile image")


def make_profile_media_router(get_user, get_db):
    router = APIRouter(prefix="/api/me/profile-media")

    @router.get("")
    def read(user=Depends(get_user), db=Depends(get_db)):
        rows = db.scalars(select(ProfileImage).where(ProfileImage.user_id == user.id))
        return {"images": {row.kind: row.url for row in rows}, "enabled": credentials() is not None}

    @router.post("/{kind}")
    async def upload(kind: MediaKind, request: Request, user=Depends(get_user), db=Depends(get_db)):
        config = credentials()
        if not config:
            raise HTTPException(503, "Хранилище изображений ещё не подключено")
        if request.headers.get("content-type") != "image/jpeg":
            raise HTTPException(415, "Выбери изображение JPEG")
        data = bytearray()
        async for chunk in request.stream():
            if len(data) + len(chunk) > MAX_BYTES:
                raise HTTPException(413, "Картинка слишком большая")
            data.extend(chunk)
        if not data.startswith(b"\xff\xd8\xff"):
            raise HTTPException(415, "Не удалось прочитать изображение")

        uid = user.id
        public_id = f"yab/profile/{kind}-{uuid4().hex}"
        width, height = (256, 256) if kind == "avatar" else (1200, 400)
        try:
            result = await cloud_request(config, "upload", {
                "public_id": public_id, "overwrite": "false", "allowed_formats": "jpg,jpeg",
                "transformation": f"c_fill,w_{width},h_{height}",
            }, data)
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
            raise HTTPException(502, "Не удалось загрузить картинку. Попробуй ещё раз.")
        url = result.get("secure_url", "")
        if result.get("public_id") != public_id or not url.startswith(f"https://res.cloudinary.com/{config[0]}/"):
            await discard(config, public_id)
            raise HTTPException(502, "Хранилище вернуло неожиданный ответ")

        try:
            db.execute(select(User.id).where(User.id == uid).with_for_update()).scalar_one()
            row = db.get(ProfileImage, (uid, kind))
            previous = row.public_id if row else None
            if row:
                row.public_id, row.url = public_id, url
            else:
                db.add(ProfileImage(user_id=uid, kind=kind, public_id=public_id, url=url))
            db.commit()
        except Exception:
            db.rollback()
            await discard(config, public_id)
            raise
        if previous:
            await discard(config, previous)
        return {"url": url}

    @router.delete("/{kind}")
    async def remove(kind: MediaKind, user=Depends(get_user), db=Depends(get_db)):
        db.execute(select(User.id).where(User.id == user.id).with_for_update()).scalar_one()
        row = db.get(ProfileImage, (user.id, kind))
        previous = row.public_id if row else None
        if row:
            db.delete(row)
        db.commit()
        config = credentials()
        if previous and config:
            await discard(config, previous)
        return {"url": None}

    return router
