import os, json, unittest
os.environ['DATABASE_URL']='sqlite:///:memory:'
from uuid import uuid4
from sqlalchemy import create_engine, select, func
from sqlalchemy.orm import sessionmaker
from database import Base, User, JeraTx
from bekovich_models import BekovichOffer, BekovichDeal, BekovichItem
from yaabik_models import YaabikState
from yaabik_service import open_companion, apply_actions, YaabikError
from yaabik_wardrobe import wardrobe, equip, unlock


class WardrobeTest(unittest.TestCase):
    def setUp(self):
        self.engine=create_engine('sqlite:///:memory:')
        Base.metadata.create_all(self.engine)
        self.sessions=sessionmaker(bind=self.engine)
        with self.sessions.begin() as db:
            db.add_all([User(id=1,first_name='One',jera=123),User(id=2,first_name='Two',jera=456)])

    def tearDown(self):
        self.engine.dispose()

    def kit(self,db,uid=1,kind='accessory'):
        identity=uuid4().hex
        db.add(BekovichOffer(id=identity,user_id=uid,signature=identity,assessment_json='{}',reward_json='{}',chest='parcel'))
        db.flush()
        db.add(BekovichDeal(id=identity,user_id=uid,request_id=identity,offer_id=identity,discs_json='[]'))
        db.flush()
        row=BekovichItem(id=identity,user_id=uid,kind=kind,chest='parcel',payload_json=json.dumps({'kind':kind}))
        db.add(row);db.flush()
        return row

    def test_old_companion_gains_starters_without_reset_or_economy_changes(self):
        with self.sessions.begin() as db:
            open_companion(db,1,'a'*32,{'prefs':{'skin':'mint'},'battery':{'level':40}})
            before=db.get(YaabikState,1).data_json
            value=wardrobe(db,1)
            self.assertEqual(value['unlocked'],['signal','studio_patch'])
            self.assertEqual(value['equipped'],{})
            self.assertEqual(value['skin'],'mint')
            self.assertEqual(db.get(YaabikState,1).data_json,before)
            self.assertEqual(db.get(User,1).jera,123)
            self.assertEqual(db.scalar(select(func.count()).select_from(JeraTx)),0)

    def test_equip_remove_and_merge_other_slots_across_visits(self):
        with self.sessions.begin() as db:
            equip(db,1,'antenna','signal');equip(db,1,'patch','studio_patch')
            self.assertEqual(equip(db,1,'antenna',None)['equipped'],{'patch':'studio_patch'})
        with self.sessions.begin() as db:
            state=open_companion(db,1,'b'*32)
            self.assertEqual(state['accessories'],{'patch':'studio_patch'})
            self.assertEqual(open_companion(db,2,'b'*32)['accessories'],{})

    def test_locked_unknown_and_wrong_slot_rejected(self):
        with self.sessions.begin() as db:
            for slot,key in [('module','nightlight'),('antenna','studio_patch'),('patch','unknown'),('bad','signal')]:
                with self.assertRaises(YaabikError):equip(db,1,slot,key)
            self.assertEqual(wardrobe(db,1)['equipped'],{})

    def test_one_kit_per_unlock_with_retry_and_ownership_check(self):
        with self.sessions.begin() as db:
            first=self.kit(db);second=self.kit(db);foreign=self.kit(db,2)
            self.assertEqual(unlock(db,1,'sprout')['kits'],1)
            self.assertEqual(unlock(db,1,'sprout')['kits'],1)
            self.assertEqual(sum(row.consumed_at is not None for row in [first,second]),1)
            self.assertIsNone(foreign.consumed_at)
            self.assertEqual(equip(db,1,'antenna','sprout')['equipped'],{'antenna':'sprout'})
            with self.assertRaises(YaabikError):equip(db,2,'antenna','sprout')
            self.assertEqual(unlock(db,1,'orbit')['kits'],0)
            with self.assertRaises(YaabikError):unlock(db,1,'nightlight')
            self.assertEqual(db.get(User,1).jera,123)

    def test_old_kit_payload_supported_and_other_kinds_never_spent(self):
        with self.sessions.begin() as db:
            ticket=self.kit(db,kind='ticket');self.kit(db,uid=2)
            with self.assertRaises(YaabikError):unlock(db,1,'orbit')
            self.assertIsNone(ticket.consumed_at)
            kit=self.kit(db);unlock(db,1,'orbit')
            self.assertEqual(json.loads(kit.payload_json)['accessory_id'],'orbit')
            self.assertIsNotNone(kit.opened_at)
            self.assertEqual(unlock(db,1,'signal')['kits'],0)

    def test_rollback_restores_kit_and_unlocked_collection(self):
        with self.sessions.begin() as db:identity=self.kit(db).id
        with self.assertRaises(RuntimeError):
            with self.sessions.begin() as db:
                unlock(db,1,'nightlight');raise RuntimeError('connection lost before commit')
        with self.sessions.begin() as db:
            self.assertIsNone(db.get(BekovichItem,identity).consumed_at)
            self.assertNotIn('nightlight',wardrobe(db,1)['unlocked'])

    def test_companion_actions_preserve_accessories_and_ignore_client_unlocks(self):
        with self.sessions.begin() as db:
            equip(db,1,'patch','studio_patch')
            value=apply_actions(db,1,[{'id':'a'*32,'kind':'prefs','value':{'skin':'mint','wardrobe':{'unlocked':['orbit']}}}])
            self.assertEqual(value['accessories'],{'patch':'studio_patch'})
            self.assertNotIn('orbit',wardrobe(db,1)['unlocked'])

    def test_routes_validate_and_rollback(self):
        from fastapi import HTTPException
        from pydantic import ValidationError
        from yaabik_api import make_yaabik_router, EquipIn, UnlockIn
        router=make_yaabik_router(lambda:None,lambda:None)
        wear=next(r.endpoint for r in router.routes if r.path=='/api/yaabik/wardrobe/equip')
        get=next(r.endpoint for r in router.routes if r.path=='/api/yaabik/wardrobe')
        opening=next(r.endpoint for r in router.routes if r.path=='/api/yaabik/wardrobe/unlock')
        with self.sessions() as db:
            user=db.get(User,1)
            with self.assertRaises(ValidationError):EquipIn(slot='wallet',accessory_id='signal')
            with self.assertRaises(HTTPException):opening(UnlockIn(accessory_id='sprout'),user,db)
            self.assertEqual(wear(EquipIn(slot='antenna',accessory_id='signal'),user,db)['equipped'],{'antenna':'signal'})
            self.assertEqual(get(user,db)['kits'],0)
