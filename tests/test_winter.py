import os
os.environ['DATABASE_URL']='sqlite:///:memory:'
import unittest
from datetime import datetime, timezone
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from database import Base, User
from winter_service import state,tap,save_card,WinterError,CUTOFF_MS

class WinterTests(unittest.TestCase):
    def setUp(self):
        self.engine=create_engine('sqlite:///:memory:')
        Base.metadata.create_all(self.engine)
        self.db=sessionmaker(bind=self.engine)()
        self.db.add_all([User(id=i,first_name='Player '+str(i)) for i in range(1,9)])
        self.db.commit()
        self.now=1796500000000
    def tearDown(self):
        self.db.close();self.engine.dispose()
    def wake(self,user=1):
        for i in range(100):tap(self.db,user,str(i),'room',self.now)
    def test_personal_progress_and_idempotency(self):
        tap(self.db,1,'a','room',self.now)
        self.assertEqual(tap(self.db,1,'a','room',self.now)['taps'],1)
        self.assertEqual(state(self.db,2,self.now)['taps'],0)
        self.assertEqual(state(self.db,1,self.now)['energy'],0)
        with self.assertRaises(WinterError):tap(self.db,1,'b','tree',self.now)
    def test_shared_energy_decay_and_permanent_unlock(self):
        self.wake();self.wake(2)
        tap(self.db,1,'one','tree',self.now)
        self.assertEqual(tap(self.db,2,'two','tree',self.now)['energy'],2)
        self.assertEqual(tap(self.db,2,'two','tree',self.now)['energy'],2)
        off=state(self.db,1,self.now+5000)
        self.assertEqual(off['energy'],0);self.assertTrue(off['unlocked'])
        save_card(self.db,1,2,'Still possible',now=self.now+5000)
    def test_five_distinct_recipients_edit_and_privacy(self):
        self.wake();tap(self.db,1,'on','tree',self.now)
        for recipient in range(2,7):result=save_card(self.db,1,recipient,'Private wish',now=self.now)
        self.assertEqual(result['remaining'],0)
        with self.assertRaises(WinterError):save_card(self.db,1,7,'sixth',now=self.now)
        with self.assertRaises(WinterError):save_card(self.db,1,2,'duplicate',now=self.now)
        card=result['my_cards'][0]
        result=save_card(self.db,1,2,'Changed',card['id'],self.now)
        self.assertEqual(result['remaining'],0)
        stranger=state(self.db,8,self.now)
        self.assertEqual(stranger['my_cards'],[])
        self.assertEqual(set(stranger['gifts'][0]),{'id','authorId','author'})
        with self.assertRaises(WinterError):save_card(self.db,8,2,'Steal',card['id'],self.now)
    def test_cutoff(self):
        expected=int(datetime(2026,12,31,18,59,tzinfo=timezone.utc).timestamp()*1000)
        self.assertEqual(CUTOFF_MS,expected)
        self.wake();tap(self.db,1,'on','tree',self.now)
        with self.assertRaises(WinterError):save_card(self.db,1,2,'Late',now=expected)

    def test_ranking_counts_only_unique_tree_taps_and_does_not_decay(self):
        self.wake();self.wake(2)
        tap(self.db,1,'one','tree',self.now)
        tap(self.db,1,'one','tree',self.now)
        tap(self.db,2,'two','tree',self.now)
        tied=state(self.db,1,self.now)
        self.assertEqual([p['rank'] for p in tied['leaderboard']],[1,1])
        tap(self.db,2,'three','tree',self.now)
        later=state(self.db,1,self.now+100000)
        self.assertEqual(later['energy'],0)
        self.assertEqual(later['my_contribution'],{'energy':1,'rank':2})
        self.assertEqual(later['leaderboard'][0]['energy'],2)
        self.assertEqual(state(self.db,3,self.now+100000)['my_contribution'],{'energy':0,'rank':None})

    def test_restart_retains_progress(self):
        tap(self.db,1,'saved','room',self.now)
        self.db.commit();self.db.close()
        self.db=sessionmaker(bind=self.engine)()
        self.assertEqual(state(self.db,1,self.now)['taps'],1)

    def test_disabled_router_and_literal_search(self):
        from unittest.mock import patch
        from fastapi import HTTPException
        from winter_api import make_winter_router
        router=make_winter_router(lambda:None,lambda:None)
        with patch.dict(os.environ,{'WINTER_EVENT_ENABLED':'0'}):
            with self.assertRaises(HTTPException) as error:
                router.dependencies[0].dependency()
            self.assertEqual(error.exception.status_code,404)
        search=next(r.endpoint for r in router.routes if r.path.endswith('/recipients'))
        self.assertEqual(search(q='%',user=self.db.get(User,1),db=self.db),[])
        self.assertTrue(search(q='Player 2',user=self.db.get(User,1),db=self.db))

if __name__=='__main__':unittest.main()
