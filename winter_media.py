"""Private Cloudinary storage, with an explicit filesystem backend for local tests."""
import io
import os
import uuid
import warnings
from pathlib import Path
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select, func
from winter_models import WinterPhoto,WinterCloudPhoto
from winter_service import SEASON, CUTOFF_MS, WinterError, clock, lock_season, person
from winter_cloudinary import upload_private,CloudAsset

MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 16_000_000

def private_root():
    configured = os.getenv('WINTER_PRIVATE_MEDIA_DIR', '').strip()
    if not configured:
        raise WinterError('Приватное хранилище фото не настроено')
    root = Path(configured).resolve()
    public = (Path(__file__).resolve().parent / 'static').resolve()
    if root == public or root.is_relative_to(public):
        raise WinterError('Фото нельзя хранить в публичной папке')
    root.mkdir(parents=True, exist_ok=True)
    return root

def photo_path(photo_id):
    try:
        if str(uuid.UUID(photo_id)) != photo_id:
            raise ValueError()
    except (ValueError, TypeError, AttributeError):
        raise WinterError('Фото не найдено')
    return private_root() / (photo_id + '.jpg')

def sanitize(data):
    if not data or len(data) > MAX_BYTES:
        raise WinterError('Выбери фото размером до 5 МБ')
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as source:
                if source.format not in ('JPEG', 'PNG', 'WEBP'):
                    raise WinterError('Поддерживаются JPEG, PNG и WebP')
                if source.width * source.height > MAX_PIXELS:
                    raise WinterError('Фото слишком большое: максимум 16 мегапикселей')
                image = ImageOps.exif_transpose(source)
                image.thumbnail((1600, 1600))
                if image.mode in ('RGBA', 'LA') or 'transparency' in image.info:
                    rgba = image.convert('RGBA')
                    result = Image.new('RGB', rgba.size, '#fafafa')
                    result.paste(rgba, mask=rgba.getchannel('A'))
                else:
                    result = image.convert('RGB')
                output = io.BytesIO()
                result.save(output, format='JPEG', quality=88)
                return output.getvalue()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise WinterError('Не удалось прочитать фото. Выбери другой файл')

def store_photo(db, user_id, raw, now=None):
    cleaned = sanitize(raw)
    now = clock() if now is None else now
    row = lock_season(db, now)
    if now >= CUTOFF_MS:
        raise WinterError('Приём открыток закрыт')
    if not row.unlocked or person(db, user_id).taps < 100:
        raise WinterError('Сначала зажгите ёлку')
    recent = db.scalar(select(func.count()).select_from(WinterPhoto).where(
        WinterPhoto.season == SEASON, WinterPhoto.owner_id == user_id,
        WinterPhoto.created_ms > now - 86400000
    )) or 0
    if recent >= 30:
        raise WinterError('На сегодня достаточно загрузок. Попробуй завтра')
    photo_id = str(uuid.uuid4())
    backend=os.getenv('WINTER_MEDIA_BACKEND','cloudinary').strip().lower()
    path=None
    try:
        if backend=='cloudinary':
            path=upload_private(photo_id,cleaned)
        elif backend=='filesystem':
            path=photo_path(photo_id)
            with path.open('xb') as output:
                output.write(cleaned)
            path.chmod(0o600)
        else:
            raise WinterError('Неизвестное приватное хранилище')
        db.add(WinterPhoto(id=photo_id, season=SEASON, owner_id=user_id,
                           card_id=None, created_ms=now, size=len(cleaned)))
        if isinstance(path,CloudAsset):
            db.add(WinterCloudPhoto(photo_id=photo_id,cloud_name=path.cloud,public_id=path.public_id))
        db.flush()
    except Exception:
        if path is not None:path.unlink(missing_ok=True)
        raise
    return photo_id, path

def owned_photo(db, user_id, photo_id):
    photo = db.get(WinterPhoto, photo_id)
    if photo is None or photo.owner_id != user_id or photo.season != SEASON:
        raise WinterError('Фото не найдено')
    cloud=db.get(WinterCloudPhoto,photo.id)
    if cloud is not None:
        return CloudAsset(cloud.cloud_name,cloud.public_id)
    path = photo_path(photo.id)
    if not path.is_file():
        raise WinterError('Фото не найдено')
    return path
