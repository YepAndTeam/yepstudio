"""All mutations are serialized by the season row; callers own the transaction."""
import time
import os
import uuid
from sqlalchemy import select, func
from database import User
from winter_models import WinterSeason, WinterPerson, WinterRequest, WinterCard, WinterPhoto

SEASON = 'winter-2026'
CUTOFF_MS = 1798743540000  # 2026-12-31 18:59 UTC
MAX_CARDS = 5
KEEP_PHOTO = object()

class WinterError(ValueError):
    pass

def clock():
    return int(time.time() * 1000)

def lock_season(db, now):
    dialect = db.get_bind().dialect.name
    if dialect == 'postgresql':
        from sqlalchemy.dialects.postgresql import insert
    elif dialect == 'sqlite':
        from sqlalchemy.dialects.sqlite import insert
    else:
        raise RuntimeError('Unsupported winter database')
    db.execute(insert(WinterSeason).values(id=SEASON, energy=0, at_ms=now, unlocked=0).on_conflict_do_nothing(index_elements=['id']))
    row = db.scalar(select(WinterSeason).where(WinterSeason.id == SEASON).with_for_update().execution_options(populate_existing=True))
    elapsed = max(0, (now-row.at_ms)//1000)
    if elapsed:
        row.energy = max(0, row.energy-elapsed)
        row.at_ms = now if row.energy == 0 else row.at_ms+elapsed*1000
    return row

def person(db, user_id):
    row = db.get(WinterPerson, (SEASON, user_id))
    if row is None:
        row = WinterPerson(season=SEASON, user_id=user_id, taps=0)
        db.add(row)
        db.flush()
    return row

def snapshot(db, user_id, row, now):
    db.flush()
    cards = db.scalars(select(WinterCard).where(WinterCard.season == SEASON)).all()
    names = dict(db.execute(select(User.id, User.first_name)).all())
    mine = [c for c in cards if c.author_id == user_id]
    attachments = dict(db.execute(select(WinterPhoto.card_id,WinterPhoto.id).where(
        WinterPhoto.season==SEASON,WinterPhoto.owner_id==user_id,WinterPhoto.card_id.in_([c.id for c in mine])
    )).all()) if mine else {}
    totals = select(WinterRequest.user_id.label('user_id'),func.count().label('energy')).where(
        WinterRequest.season==SEASON,WinterRequest.kind=='tree'
    ).group_by(WinterRequest.user_id).subquery()
    leaders = db.execute(select(totals.c.user_id,totals.c.energy,User.first_name).join(
        User,User.id==totals.c.user_id
    ).order_by(totals.c.energy.desc(),totals.c.user_id).limit(10)).all()
    my_energy = db.scalar(select(totals.c.energy).where(totals.c.user_id==user_id)) or 0
    my_rank = 1+(db.scalar(select(func.count()).select_from(totals).where(totals.c.energy>my_energy)) or 0) if my_energy else None
    leaderboard = [{'user_id':str(uid),'name':name,'energy':energy,
                    'rank':1+sum(other.energy>energy for other in leaders)} for uid,energy,name in leaders]
    return {'season': SEASON, 'taps': person(db,user_id).taps, 'energy': row.energy,
            'tree_taps':my_energy, 'server_time_ms': now, 'unlocked': bool(row.unlocked), 'threshold': 1,
            'closed': now >= CUTOFF_MS, 'cards_enabled':os.getenv('WINTER_CARDS_ENABLED','0')=='1', 'remaining': MAX_CARDS-len(mine),
            'leaderboard':leaderboard,'my_contribution':{'energy':my_energy,'rank':my_rank},
            'gifts': [{'id': c.id, 'authorId': str(c.author_id), 'author': names.get(c.author_id,'Игрок')} for c in cards],
            'my_cards': [{'id':c.id,'recipient':str(c.recipient_id),'text':c.message,'photo_id':attachments.get(c.id)} for c in mine]}

def state(db, user_id, now=None):
    now = clock() if now is None else now
    return snapshot(db,user_id,lock_season(db,now),now)

def tap(db,user_id,request_id,kind,now=None):
    now = clock() if now is None else now
    row = lock_season(db,now)
    previous = db.get(WinterRequest,(SEASON,user_id,request_id))
    if previous:
        if previous.kind != kind:
            raise WinterError('Этот запрос уже использован для другого действия')
        return snapshot(db,user_id,row,now)
    player = person(db,user_id)
    if kind == 'room':
        player.taps = min(100,player.taps+1)
    elif kind == 'tree':
        if player.taps < 100:
            raise WinterError('Сначала включи свет в комнате')
        if row.energy == 0:
            row.at_ms = now
        row.energy += 1
        row.unlocked = 1
    else:
        raise WinterError('Неизвестная кнопка')
    db.add(WinterRequest(season=SEASON,user_id=user_id,request_id=request_id,kind=kind))
    return snapshot(db,user_id,row,now)

def save_card(db,user_id,recipient_id,message,card_id=None,now=None,*,photo_id=KEEP_PHOTO):
    now = clock() if now is None else now
    row = lock_season(db,now)
    if now >= CUTOFF_MS:
        raise WinterError('Приём открыток закрыт')
    if not row.unlocked or person(db,user_id).taps < 100:
        raise WinterError('Сначала зажгите ёлку')
    if recipient_id == user_id or db.get(User,recipient_id) is None:
        raise WinterError('Выбери другого пользователя YAB')
    message = message.strip()
    if not message or len(message)>1000:
        raise WinterError('Пожелание должно содержать от 1 до 1000 символов')
    mine = db.scalars(select(WinterCard).where(WinterCard.season==SEASON,WinterCard.author_id==user_id)).all()
    existing = next((c for c in mine if c.id==card_id),None)
    if card_id and existing is None:
        raise WinterError('Открытка не найдена')
    if any(c.recipient_id==recipient_id and c is not existing for c in mine):
        raise WinterError('Для этого получателя уже есть открытка')
    if existing is None:
        if len(mine)>=MAX_CARDS:
            raise WinterError('Можно оставить только 5 открыток')
        existing = WinterCard(id=str(uuid.uuid4()),season=SEASON,author_id=user_id)
        db.add(existing)
    existing.recipient_id=recipient_id
    existing.message=message
    if photo_id is not KEEP_PHOTO:
        attachment = db.get(WinterPhoto,photo_id) if photo_id else None
        if photo_id and (attachment is None or attachment.season!=SEASON or attachment.owner_id!=user_id or attachment.card_id not in (None,existing.id)):
            raise WinterError('Фото не найдено или уже прикреплено к другой открытке')
        old = db.scalar(select(WinterPhoto).where(WinterPhoto.card_id==existing.id))
        if old is not None and old is not attachment:
            old.card_id=None
            db.flush()
        if attachment is not None:
            attachment.card_id=existing.id
    return snapshot(db,user_id,row,now)
