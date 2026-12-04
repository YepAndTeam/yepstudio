import os
os.environ['DATABASE_URL']='sqlite:///:memory:'
import hashlib
import hmac
import json
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlencode
from fastapi import FastAPI,Depends,Header,HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
import auth
from database import Base,User
from runtime_config import router as config_router
from winter_api import make_winter_router
from winter_models import WinterPerson,WinterRequest
from winter_service import SEASON

class WinterDeployTests(unittest.TestCase):
    def setUp(self):
        self.folder=tempfile.TemporaryDirectory()
        self.engine=create_engine('sqlite:///'+str(Path(self.folder.name)/'test.db'),connect_args={'check_same_thread':False})
        Base.metadata.create_all(self.engine);sessions=sessionmaker(bind=self.engine)
        with sessions.begin() as db:
            db.add_all([User(id=1,first_name='Admin',role='admin'),User(id=2,first_name='Player')])
            db.add(WinterPerson(season=SEASON,user_id=2,taps=100))
            db.add_all([WinterRequest(season=SEASON,user_id=2,request_id=str(i),kind='tree') for i in range(10)])
        def get_db():
            with sessions() as db:yield db
        def get_user(x_init_data:str=Header(default=''),db=Depends(get_db)):
            data=auth.validate_init_data(x_init_data)
            if not data:raise HTTPException(401,'Bad initData')
            return db.get(User,data['user']['id'])
        self.flags=patch.dict(os.environ,{'WINTER_EVENT_ENABLED':'1','WINTER_CARDS_ENABLED':'0'})
        self.flags.start();self.token=patch.object(auth,'BOT_TOKEN','test-token');self.token.start()
        self.dev=patch.object(auth,'DEV_USER_ID','');self.dev.start()
        self.app=FastAPI();self.app.include_router(config_router)
        self.app.include_router(make_winter_router(get_user,get_db,subscription_checker=lambda uid:True))
        self.app.mount('/',StaticFiles(directory=Path(__file__).resolve().parents[1]/'static',html=True))
        self.client=TestClient(self.app)
    def tearDown(self):
        self.client.close();self.flags.stop();self.token.stop();self.dev.stop();self.engine.dispose();self.folder.cleanup()
    def headers(self,uid):
        values={'auth_date':str(int(time.time())),'user':json.dumps({'id':uid,'first_name':'Player'})}
        secret=hmac.new(b'WebAppData',b'test-token',hashlib.sha256).digest()
        values['hash']=hmac.new(secret,'\n'.join(f'{key}={value}' for key,value in sorted(values.items())).encode(),hashlib.sha256).hexdigest()
        return {'X-Init-Data':urlencode(values)}
    def test_runtime_switch_and_built_entry(self):
        config=self.client.get('/api/runtime-config.js')
        self.assertEqual(config.headers['cache-control'],'no-store')
        self.assertIn('"winter_event": true',config.text);self.assertIn('"winter_cards": false',config.text)
        html=self.client.get('/').text
        self.assertLess(html.index('/api/runtime-config.js'),html.index('type="module"'))
        with patch.dict(os.environ,{'WINTER_EVENT_ENABLED':'0','WINTER_CARDS_ENABLED':'1'}):
            config=self.client.get('/api/runtime-config.js').text
            self.assertIn('"winter_event": false',config);self.assertIn('"winter_cards": false',config)
            self.assertEqual(self.client.get('/api/winter',headers=self.headers(2)).status_code,404)
    def test_real_auth_header_required_not_test_header(self):
        self.assertEqual(self.client.get('/api/winter').status_code,401)
        self.assertEqual(self.client.get('/api/winter',headers={'X-Winter-Test-User':'910001'}).status_code,401)
        self.assertEqual(self.client.get('/api/winter',headers={'X-Init-Data':'dev'}).status_code,401)
        self.assertEqual(self.client.get('/api/winter',headers=self.headers(2)).status_code,200)
    def test_deferred_cards_and_photos_cannot_be_enabled_by_client(self):
        headers=self.headers(2)
        self.assertFalse(self.client.get('/api/winter',headers=headers).json()['cards_enabled'])
        result=self.client.post('/api/winter/cards',headers=headers,json={'recipient_id':1,'text':'not accepted yet'})
        self.assertEqual(result.status_code,409)
        result=self.client.post('/api/winter/photos',headers={**headers,'Content-Type':'image/jpeg'},content=b'not an image')
        self.assertEqual(result.status_code,409)
    def test_saved_prize_and_admin_permissions_with_telegram_auth(self):
        headers=self.headers(2)
        with patch('winter_bonus.secrets.randbelow',return_value=0):
            result=self.client.post('/api/winter/bonus/open',headers=headers,json={})
        self.assertEqual(result.status_code,200);self.assertEqual(result.json()['result'],'telegram')
        self.assertEqual(self.client.post('/api/winter/bonus/open',headers=headers,json={}).json()['result'],'telegram')
        self.assertEqual(self.client.get('/api/winter/admin/prizes',headers=headers).status_code,403)
        rows=self.client.get('/api/winter/admin/prizes',headers=self.headers(1)).json()['items']
        self.assertEqual(rows[0]['status'],'pending')
        self.assertEqual(self.client.post('/api/winter/admin/prizes/status',headers=headers,json={'user_id':2,'status':'sent'}).status_code,403)
        self.assertEqual(self.client.post('/api/winter/local/subscription',headers=headers,json={'mode':'ok'}).status_code,405)

    def test_theme_changes_are_locked_only_during_the_event(self):
        from runtime_config import require_theme_change
        with patch.dict(os.environ,{'WINTER_EVENT_ENABLED':'1'}):
            with self.assertRaises(HTTPException) as error:require_theme_change()
            self.assertEqual(error.exception.status_code,409)
        with patch.dict(os.environ,{'WINTER_EVENT_ENABLED':'0'}):require_theme_change()

    def test_release_defaults_to_winter_with_cards_closed(self):
        from runtime_config import public_config
        with patch.dict(os.environ,{},clear=True):
            self.assertEqual(public_config(),{'winter_event':True,'winter_cards':False})

if __name__=='__main__':unittest.main()
