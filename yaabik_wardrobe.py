"""Permanent cosmetic unlocks. One Bekovich kit unlocks one chosen accessory."""
import json
from datetime import datetime
from pathlib import Path
from sqlalchemy import select, func
from bekovich_models import BekovichItem

CATALOG = json.loads(Path(__file__).with_name('yaabik_accessories.json').read_text(encoding='utf-8'))
BY_ID = {item['id']: item for item in CATALOG}
STARTERS = {item['id'] for item in CATALOG if item['starter']}
SLOTS = {'antenna', 'patch', 'module'}


def unlocked(data):
    return STARTERS | {key for key in data.get('wardrobe', {}).get('unlocked', []) if key in BY_ID}


def equipped(data):
    owned = unlocked(data)
    return {slot: key for slot, key in data.get('wardrobe', {}).get('equipped', {}).items()
            if slot in SLOTS and key in owned and BY_ID[key]['slot'] == slot}


def view(db, uid, data):
    kits = db.scalar(select(func.count()).select_from(BekovichItem).where(
        BekovichItem.user_id == uid, BekovichItem.kind == 'accessory', BekovichItem.consumed_at.is_(None)))
    return {'unlocked': sorted(unlocked(data)), 'equipped': equipped(data), 'kits': kits,
            'skin': data['prefs']['skin']}


def wardrobe(db, uid):
    from yaabik_service import state_row
    _, data, _ = state_row(db, uid)
    return view(db, uid, data)


def equip(db, uid, slot, accessory_id):
    from yaabik_service import state_row, save, YaabikError
    row, data, _ = state_row(db, uid)
    if slot not in SLOTS:
        raise YaabikError('Неизвестное место для детали')
    if accessory_id is not None:
        if accessory_id not in unlocked(data):
            raise YaabikError('Сначала получи эту деталь в примерочной')
        if BY_ID[accessory_id]['slot'] != slot:
            raise YaabikError('Деталь не подходит для этого места')
    worn = equipped(data)
    if accessory_id is None:
        worn.pop(slot, None)
    else:
        worn[slot] = accessory_id
    data.setdefault('wardrobe', {})['equipped'] = worn
    data['revision'] += 1
    save(row, data)
    return view(db, uid, data)


def unlock(db, uid, accessory_id):
    from yaabik_service import state_row, save, YaabikError
    # The same per-user lock as companion actions serializes two devices and retries.
    row, data, _ = state_row(db, uid)
    if accessory_id not in BY_ID:
        raise YaabikError('Такой детали нет в коллекции')
    if accessory_id in unlocked(data):
        return view(db, uid, data)
    kit = db.scalar(select(BekovichItem).where(
        BekovichItem.user_id == uid, BekovichItem.kind == 'accessory', BekovichItem.consumed_at.is_(None)
    ).order_by(BekovichItem.created_at, BekovichItem.id).limit(1).with_for_update())
    if kit is None:
        raise YaabikError('Нужен набор деталей из посылки Бековича')
    kit.consumed_at = datetime.utcnow()
    kit.opened_at = kit.opened_at or kit.consumed_at
    payload = json.loads(kit.payload_json)
    payload['accessory_id'] = accessory_id
    kit.payload_json = json.dumps(payload, ensure_ascii=False)
    data.setdefault('wardrobe', {})['unlocked'] = sorted(unlocked(data) | {accessory_id})
    data['revision'] += 1
    save(row, data)
    db.flush()
    return view(db, uid, data)
