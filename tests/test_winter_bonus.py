import os
os.environ['DATABASE_URL']='sqlite:///:memory:'
import json
import unittest
from unittest.mock import patch,MagicMock
from sqlalchemy import create_engine,select,func
from sqlalchemy.orm import sessionmaker
from database import Base,User
from winter_models import WinterRequest,WinterPerson,WinterBonus
from winter_service import SEASON,WinterError
from winter_bonus import bonus_state,confirm_subscription,draw_bonus,manual_prizes,mark_manual,verify_subscription,SubscriptionUnavailable

class WinterBonusTests(unittest.TestCase):
    def setUp(self):
        self.engine=create_engine('sqlite:///:memory:');Base.metadata.create_all(self.engine)
        self.db=sessionmaker(bind=self.engine)();self.now=1796500000000
        self.db.add_all([User(id=1,first_name='Admin',role='admin'),User(id=2,first_name='Player')]);self.db.commit()
    def tearDown(self):self.db.close();self.engine.dispose()
    def eligible(self,count=10):
        self.db.add(WinterPerson(season=SEASON,user_id=2,taps=100))
        self.db.add_all([WinterRequest(season=SEASON,user_id=2,request_id=str(i),kind='tree') for i in range(count)])
        self.db.flush()
    def test_ten_clicks_and_subscription_required(self):
        self.eligible(9)
        self.assertFalse(bonus_state(self.db,2)['eligible'])
        with self.assertRaises(WinterError):confirm_subscription(self.db,2,self.now)
        self.db.add(WinterRequest(season=SEASON,user_id=2,request_id='tenth',kind='tree'));self.db.flush()
        with self.assertRaises(WinterError):draw_bonus(self.db,2,self.now)
        confirm_subscription(self.db,2,self.now)
        with patch('winter_bonus.secrets.randbelow',return_value=0):self.assertEqual(draw_bonus(self.db,2,self.now)['result'],'telegram')
    def test_exact_probability_boundaries(self):
        self.eligible()
        for value,expected in [(0,'telegram'),(4,'telegram'),(5,'beka'),(34,'beka'),(35,'bot'),(89,'bot'),(90,'coal'),(99,'coal')]:
            bonus=self.db.get(WinterBonus,(SEASON,2))
            if bonus:self.db.delete(bonus);self.db.flush()
            confirm_subscription(self.db,2,self.now)
            with patch('winter_bonus.secrets.randbelow',return_value=value):
                self.assertEqual(draw_bonus(self.db,2,self.now)['result'],expected)
    def test_retries_and_restart_never_draw_again(self):
        self.eligible();confirm_subscription(self.db,2,self.now)
        with patch('winter_bonus.secrets.randbelow',return_value=12) as random:
            first=draw_bonus(self.db,2,self.now)
            self.assertEqual(draw_bonus(self.db,2,self.now+1000),first)
            self.assertEqual(random.call_count,1)
        self.db.commit();self.db.close();self.db=sessionmaker(bind=self.engine)()
        with patch('winter_bonus.secrets.randbelow',side_effect=AssertionError('reroll')):
            self.assertEqual(draw_bonus(self.db,2,self.now+2000)['result'],'beka')
        self.assertEqual(self.db.scalar(select(func.count()).select_from(WinterBonus)),1)
    def test_manual_list_and_status_do_not_include_cards(self):
        self.eligible();confirm_subscription(self.db,2,self.now)
        with patch('winter_bonus.secrets.randbelow',return_value=0):draw_bonus(self.db,2,self.now)
        rows=manual_prizes(self.db)
        self.assertEqual(rows[0]['status'],'pending')
        self.assertEqual(set(rows[0]),{'user_id','name','username','prize','status','drawn_ms','sent_ms'})
        first=mark_manual(self.db,1,2,'sent',self.now+100)
        self.assertEqual(mark_manual(self.db,1,2,'sent',self.now+200),first)
        self.assertEqual(mark_manual(self.db,1,2,'pending',self.now+300)['sent_ms'],None)
    def test_subscription_statuses_and_failures(self):
        for status,expected in [('member',True),('administrator',True),('creator',True),('left',False),('kicked',False)]:
            response=MagicMock();response.__enter__.return_value=response
            response.read.return_value=json.dumps({'ok':True,'result':{'status':status}}).encode()
            with patch.dict(os.environ,{'BOT_TOKEN':'test-only-token'}),patch('winter_bonus.urllib.request.urlopen',return_value=response) as call:
                self.assertEqual(verify_subscription(2),expected)
                self.assertEqual(json.loads(call.call_args.args[0].data)['chat_id'],'@yab_just')
        with patch.dict(os.environ,{'BOT_TOKEN':'test-only-token'}),patch('winter_bonus.urllib.request.urlopen',side_effect=OSError('secret-token-url')):
            with self.assertRaises(SubscriptionUnavailable) as error:verify_subscription(2)
            self.assertNotIn('secret',str(error.exception))
        self.assertIsNone(bonus_state(self.db,2)['result'])

if __name__=='__main__':unittest.main()
