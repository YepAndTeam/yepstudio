import json
import os
import secrets
import urllib.request
from sqlalchemy import select,func
from database import User
from winter_models import WinterBonus,WinterRequest
from winter_service import SEASON,WinterError,clock,lock_season

CHANNEL_URL='https://t.me/yab_just'
CHANNEL_ID='@yab_just'
PRIZES=[('telegram',5),('beka',30),('bot',55),('coal',10)]

class SubscriptionUnavailable(Exception):
    pass

def verify_subscription(user_id):
    token=os.getenv('BOT_TOKEN','').strip()
    if not token:
        raise SubscriptionUnavailable('Проверка подписки ещё не настроена')
    body=json.dumps({'chat_id':CHANNEL_ID,'user_id':user_id}).encode()
    request=urllib.request.Request('https://api.telegram.org/bot'+token+'/getChatMember',data=body,headers={'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(request,timeout=8) as response:
            value=json.load(response)
        member=value.get('result',{})
        if not value.get('ok') or not isinstance(member,dict):raise ValueError()
        status=member.get('status')
        if status in ('creator','administrator','member'):return True
        if status=='restricted':return member.get('is_member') is True
        if status in ('left','kicked'):return False
        raise ValueError()
    except Exception:
        # Never include urllib exception text: its URL contains the bot token.
        raise SubscriptionUnavailable('Не удалось проверить подписку. Попробуй снова') from None

def tree_taps(db,user_id):
    return db.scalar(select(func.count()).select_from(WinterRequest).where(
        WinterRequest.season==SEASON,WinterRequest.user_id==user_id,WinterRequest.kind=='tree'
    )) or 0

def bonus_state(db,user_id):
    bonus=db.get(WinterBonus,(SEASON,user_id))
    count=tree_taps(db,user_id)
    return {'eligible':count>=10,'tree_taps':count,'required_taps':10,
            'result':bonus.prize if bonus else None,'channel_url':CHANNEL_URL,
            'verified':bool(bonus and bonus.verified_ms)}

def confirm_subscription(db,user_id,now=None):
    now=clock() if now is None else now
    lock_season(db,now)
    if tree_taps(db,user_id)<10:raise WinterError('Сначала дай ёлке энергию: нужно 10 кликов')
    bonus=db.get(WinterBonus,(SEASON,user_id))
    if bonus is None:
        bonus=WinterBonus(season=SEASON,user_id=user_id,verified_ms=now,status='unopened')
        db.add(bonus)
    else:bonus.verified_ms=now
    db.flush()
    return bonus_state(db,user_id)

def draw_bonus(db,user_id,now=None):
    now=clock() if now is None else now
    lock_season(db,now)
    bonus=db.get(WinterBonus,(SEASON,user_id))
    if bonus and bonus.prize:return bonus_state(db,user_id)
    if tree_taps(db,user_id)<10 or bonus is None or not bonus.verified_ms:
        raise WinterError('Подтверди подписку и сделай 10 кликов по гирлянде')
    value=secrets.randbelow(100)
    total=0
    for prize,chance in PRIZES:
        total+=chance
        if value<total:break
    bonus.prize=prize
    bonus.drawn_ms=now
    bonus.status='pending' if prize in ('telegram','beka') else 'queued' if prize=='bot' else 'none'
    db.flush()
    return bonus_state(db,user_id)

def manual_prizes(db,limit=50,offset=0):
    rows=db.execute(select(WinterBonus,User).join(User,User.id==WinterBonus.user_id).where(
        WinterBonus.season==SEASON,WinterBonus.prize.in_(('telegram','beka'))
    ).order_by(WinterBonus.drawn_ms,WinterBonus.user_id).offset(offset).limit(limit)).all()
    return [{'user_id':str(b.user_id),'name':u.first_name,'username':u.username or '',
             'prize':b.prize,'status':b.status,'drawn_ms':b.drawn_ms,'sent_ms':b.sent_ms} for b,u in rows]

def mark_manual(db,admin_id,user_id,status,now=None):
    now=clock() if now is None else now
    lock_season(db,now)
    bonus=db.get(WinterBonus,(SEASON,user_id))
    if bonus is None or bonus.prize not in ('telegram','beka'):raise WinterError('Ручной приз не найден')
    if status not in ('pending','sent'):raise WinterError('Неизвестный статус')
    if bonus.status!=status:
        bonus.status=status;bonus.sent_ms=now if status=='sent' else None;bonus.updated_by=admin_id
    db.flush()
    return {'user_id':str(user_id),'status':bonus.status,'sent_ms':bonus.sent_ms}
