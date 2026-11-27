import json
from datetime import datetime

from sqlalchemy import select

from bekovich_models import BekovichItem
from bekovich_service import BekovichError
from database import User


def bait_packs(db, user_id):
    return db.scalars(
        select(BekovichItem)
        .where(BekovichItem.user_id == user_id, BekovichItem.kind == "bait")
        .order_by(BekovichItem.created_at, BekovichItem.id)
    )


def remaining(pack, payload):
    return 0 if pack.consumed_at else max(0, 3 - len(payload.get("fishing_casts", [])))


def bait_count(db, user_id):
    return sum(remaining(pack, json.loads(pack.payload_json)) for pack in bait_packs(db, user_id))


def use_moon_bait(db, user_id, request_id):
    db.execute(select(User.id).where(User.id == user_id).with_for_update()).scalar_one()
    inventory = [(pack, json.loads(pack.payload_json)) for pack in bait_packs(db, user_id)]
    available = sum(remaining(pack, data) for pack, data in inventory)
    if any(request_id in data.get("fishing_casts", []) for _, data in inventory):
        return available
    for pack, data in inventory:
        if not remaining(pack, data):
            continue
        casts = data.setdefault("fishing_casts", [])
        casts.append(request_id)
        pack.payload_json = json.dumps(data, ensure_ascii=False)
        if len(casts) == 3:
            pack.consumed_at = datetime.utcnow()
        return available - 1
    raise BekovichError(409, "Лунная наживка закончилась")
