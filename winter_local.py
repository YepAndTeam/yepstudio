"""Isolated winter API. Never imports main.py or connects to the production database."""
import os
from pathlib import Path
ROOT=Path(__file__).resolve().parent
os.environ['DATABASE_URL']='sqlite:///'+str(ROOT/'.winter-local.sqlite3').replace('\\','/')
os.environ['WINTER_EVENT_ENABLED']='1'
os.environ['WINTER_CARDS_ENABLED']='1'
os.environ['WINTER_PRIVATE_MEDIA_DIR']=str(ROOT/'.winter-private-media')
# Default stays offline. Set WINTER_LOCAL_MEDIA_BACKEND=cloudinary explicitly for a credentialed local integration test.
os.environ['WINTER_MEDIA_BACKEND']=os.getenv('WINTER_LOCAL_MEDIA_BACKEND','filesystem')
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from database import Base, User, engine, SessionLocal
import winter_models
from winter_api import make_winter_router
from winter_bonus import SubscriptionUnavailable
from pydantic import BaseModel
from typing import Literal
from fastapi import Depends

Base.metadata.create_all(engine)
with SessionLocal.begin() as db:
    for uid,name,username in [(910001,'Снежный тестировщик','snow_tester'),(910002,'Зимний гость','winter_guest'),(910003,'Бек (тест)','bek_test'),(910004,'Диана (тест)','diana_test'),(910005,'Тимур (тест)','timur_test'),(910006,'Алина (тест)','alina_test')]:
        if db.get(User,uid) is None:db.add(User(id=uid,first_name=name,username=username,role='admin' if uid==910001 else 'user'))
    db.get(User,910001).role='admin'
app=FastAPI(title='YAB winter isolated local API')
app.add_middleware(CORSMiddleware,allow_origins=['http://127.0.0.1:5190','http://localhost:5190'],allow_methods=['GET','POST'],allow_headers=['Content-Type','X-Winter-Test-User'])
def get_db():
    with SessionLocal() as db:
        yield db

def get_user(x_winter_test_user:str=Header(default=None)):
    if x_winter_test_user not in ('910001','910002'):
        raise HTTPException(401,'Unknown local test account')
    with SessionLocal() as db:
        user=db.get(User,int(x_winter_test_user));db.expunge(user);return user
subscription_modes={}
def local_subscription(user_id):
    mode=subscription_modes.get(user_id,'ok')
    if mode=='error':raise SubscriptionUnavailable('Тестовый сбой проверки. Попробуй снова')
    return mode=='ok'

class LocalSubscriptionIn(BaseModel):
    mode:Literal['ok','missing','error']

@app.post('/api/winter/local/subscription')
def local_subscription_mode(body:LocalSubscriptionIn,user=Depends(get_user)):
    subscription_modes[user.id]=body.mode
    return {'mode':body.mode}

app.include_router(make_winter_router(get_user,get_db,subscription_checker=local_subscription))
