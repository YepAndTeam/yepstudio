import os
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from fastapi.responses import FileResponse,Response
from pydantic import BaseModel, Field
from typing import Literal, Optional
from sqlalchemy import select, or_
from database import User
from winter_service import state, tap, save_card, WinterError, KEEP_PHOTO
from winter_media import MAX_BYTES, store_photo, owned_photo
from winter_cloudinary import CloudAsset,CloudMediaError
from runtime_config import winter_enabled
from winter_bonus import bonus_state, confirm_subscription, draw_bonus, manual_prizes, mark_manual, verify_subscription, SubscriptionUnavailable

class TapIn(BaseModel):
    request_id: str = Field(pattern=r'^[a-f0-9-]{32,36}$')
    kind: Literal['room','tree']

class CardIn(BaseModel):
    recipient_id: int
    text: str = Field(min_length=1,max_length=1000)
    card_id: Optional[str] = Field(default=None,max_length=36)
    photo_id: Optional[str] = Field(default=None,pattern=r'^[a-f0-9-]{36}$')

class ManualPrizeIn(BaseModel):
    user_id:int
    status:Literal['pending','sent']

def make_winter_router(get_user,get_db,get_admin=None,subscription_checker=None):
    checker=subscription_checker or verify_subscription
    if get_admin is None:
        def get_admin(user=Depends(get_user)):
            if user.role!='admin':raise HTTPException(403,'Только для администратора')
            return user
    def enabled():
        if not winter_enabled():
            raise HTTPException(404,'Зимний ивент отключён')
    router=APIRouter(prefix='/api/winter',dependencies=[Depends(enabled)])
    def cards_enabled():
        if os.getenv('WINTER_CARDS_ENABLED','0')!='1':
            raise HTTPException(409,'Открытки пока готовятся. Приём ещё не открыт')
    def run(db,action):
        try:
            result=action();db.commit();return result
        except WinterError as error:
            db.rollback();raise HTTPException(409,str(error))
    @router.get('/bonus')
    def bonus(user=Depends(get_user),db=Depends(get_db)):
        return bonus_state(db,user.id)
    async def verify_and_save(user,db,draw=False):
        current=bonus_state(db,user.id)
        db.rollback()
        if current['result']:return current
        if not current['eligible']:raise HTTPException(409,'Сначала сделай 10 кликов по гирлянде')
        from starlette.concurrency import run_in_threadpool
        try:subscribed=await run_in_threadpool(checker,user.id)
        except SubscriptionUnavailable as error:raise HTTPException(503,str(error))
        if not subscribed:raise HTTPException(403,'Пока не вижу подписку. Подпишись на @yab_just и проверь снова')
        def action():
            result=confirm_subscription(db,user.id)
            return draw_bonus(db,user.id) if draw else result
        return run(db,action)
    @router.post('/bonus/check')
    async def check_bonus(user=Depends(get_user),db=Depends(get_db)):
        return await verify_and_save(user,db)
    @router.post('/bonus/open')
    async def open_bonus(user=Depends(get_user),db=Depends(get_db)):
        return await verify_and_save(user,db,draw=True)
    @router.get('/admin/prizes')
    def prize_list(limit:int=Query(default=50,ge=1,le=100),offset:int=Query(default=0,ge=0),admin=Depends(get_admin),db=Depends(get_db)):
        return {'items':manual_prizes(db,limit,offset)}
    @router.post('/admin/prizes/status')
    def prize_status(body:ManualPrizeIn,admin=Depends(get_admin),db=Depends(get_db)):
        return run(db,lambda:mark_manual(db,admin.id,body.user_id,body.status))
    @router.get('')
    def read(user=Depends(get_user),db=Depends(get_db)):
        return run(db,lambda:state(db,user.id))
    @router.post('/tap')
    def press(body:TapIn,user=Depends(get_user),db=Depends(get_db)):
        return run(db,lambda:tap(db,user.id,body.request_id,body.kind))
    @router.post('/cards',dependencies=[Depends(cards_enabled)])
    def save(body:CardIn,user=Depends(get_user),db=Depends(get_db)):
        photo = body.photo_id if 'photo_id' in body.model_fields_set else KEEP_PHOTO
        return run(db,lambda:save_card(db,user.id,body.recipient_id,body.text,body.card_id,photo_id=photo))
    @router.post('/photos',dependencies=[Depends(cards_enabled)])
    async def upload(request:Request,user=Depends(get_user),db=Depends(get_db)):
        if request.headers.get('content-type','').split(';')[0] not in ('image/jpeg','image/png','image/webp'):
            raise HTTPException(415,'Выбери фото JPEG, PNG или WebP')
        data=bytearray()
        async for chunk in request.stream():
            if len(data)+len(chunk)>MAX_BYTES:
                raise HTTPException(413,'Максимальный размер фото — 5 МБ')
            data.extend(chunk)
        path=None
        try:
            from starlette.concurrency import run_in_threadpool
            photo_id,path=await run_in_threadpool(store_photo,db,user.id,bytes(data))
            db.commit()
            return {'photo_id':photo_id}
        except CloudMediaError as error:
            db.rollback()
            if path is not None:path.unlink(missing_ok=True)
            raise HTTPException(error.status_code,str(error))
        except WinterError as error:
            db.rollback()
            if path is not None:path.unlink(missing_ok=True)
            raise HTTPException(409,str(error))
        except Exception:
            db.rollback()
            if path is not None:path.unlink(missing_ok=True)
            raise
    @router.get('/photos/{photo_id}')
    def photo(photo_id:str,user=Depends(get_user),db=Depends(get_db)):
        try:path=owned_photo(db,user.id,photo_id)
        except WinterError:raise HTTPException(404,'Фото не найдено')
        headers={
            'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
            'Content-Disposition':'inline; filename="winter-card.jpg"',
        }
        if isinstance(path,CloudAsset):
            try:data=path.read_private()
            except CloudMediaError as error:raise HTTPException(error.status_code,str(error))
            return Response(data,media_type='image/jpeg',headers=headers)
        return FileResponse(path,media_type='image/jpeg',headers=headers)
    @router.get('/recipients')
    def recipients(q:str='',user=Depends(get_user),db=Depends(get_db)):
        query=q.strip().lstrip('@')[:100]
        stmt=select(User).where(User.id!=user.id)
        if query:
            pattern='%'+query.replace('\\','\\\\').replace('%','\\%').replace('_','\\_')+'%'
            stmt=stmt.where(or_(User.first_name.ilike(pattern,escape='\\'),User.username.ilike(pattern,escape='\\')))
        return [{'id':str(p.id),'name':p.first_name,'username':p.username or ''} for p in db.scalars(stmt.order_by(User.first_name,User.id).limit(20))]
    return router
