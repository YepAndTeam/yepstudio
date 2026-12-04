import os
os.environ['DATABASE_URL']='sqlite:///:memory:'
import io
import tempfile
import unittest
from unittest.mock import patch
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from database import Base, User
from winter_service import state, tap, save_card, WinterError, CUTOFF_MS
from winter_media import store_photo, owned_photo, sanitize, private_root, MAX_BYTES

def picture(color='red'):
    image=Image.new('RGB',(64,48),color)
    metadata=Image.Exif();metadata[270]='private camera metadata'
    output=io.BytesIO();image.save(output,'JPEG',exif=metadata)
    return output.getvalue()

class WinterMediaTests(unittest.TestCase):
    def setUp(self):
        self.folder=tempfile.TemporaryDirectory()
        self.config=patch.dict(os.environ,{'WINTER_PRIVATE_MEDIA_DIR':self.folder.name,'WINTER_MEDIA_BACKEND':'filesystem'})
        self.config.start()
        self.engine=create_engine('sqlite:///:memory:')
        Base.metadata.create_all(self.engine)
        self.db=sessionmaker(bind=self.engine)()
        self.db.add_all([User(id=1,first_name='Sender'),User(id=2,first_name='Recipient'),User(id=3,first_name='Stranger')])
        self.db.commit();self.now=1796500000000
    def tearDown(self):
        self.db.close();self.engine.dispose();self.config.stop();self.folder.cleanup()
    def wake(self):
        for i in range(100):tap(self.db,1,str(i),'room',self.now)
        tap(self.db,1,'light','tree',self.now)
    def test_private_photo_survives_session_and_not_public(self):
        self.wake()
        photo_id,path=store_photo(self.db,1,picture(),self.now)
        result=save_card(self.db,1,2,'Private wish',now=self.now,photo_id=photo_id)
        self.assertEqual(result['my_cards'][0]['photo_id'],photo_id)
        self.db.commit();self.db.close();self.db=sessionmaker(bind=self.engine)()
        self.assertTrue(owned_photo(self.db,1,photo_id).is_file())
        for other in (2,3):
            with self.assertRaises(WinterError):owned_photo(self.db,other,photo_id)
            public=state(self.db,other,self.now)
            self.assertNotIn(photo_id,str(public))
        with Image.open(path) as image:
            self.assertEqual(image.format,'JPEG')
            self.assertEqual(len(image.getexif()),0)
    def test_replace_remove_and_keep_omitted_attachment(self):
        self.wake()
        first,_=store_photo(self.db,1,picture(),self.now)
        card=save_card(self.db,1,2,'One',now=self.now,photo_id=first)['my_cards'][0]
        kept=save_card(self.db,1,2,'Two',card['id'],self.now)
        self.assertEqual(kept['my_cards'][0]['photo_id'],first)
        second,_=store_photo(self.db,1,picture('blue'),self.now)
        updated=save_card(self.db,1,2,'Three',card['id'],self.now,photo_id=second)
        self.assertEqual(updated['my_cards'][0]['photo_id'],second)
        with self.assertRaises(WinterError):
            with self.db.begin_nested():save_card(self.db,1,3,'Reuse',now=self.now,photo_id=second)
        removed=save_card(self.db,1,2,'Four',card['id'],self.now,photo_id=None)
        self.assertIsNone(removed['my_cards'][0]['photo_id'])
    def test_invalid_image_and_storage_fail_closed(self):
        with self.assertRaises(WinterError):sanitize(b'<svg onload="alert(1)"/>')
        with self.assertRaises(WinterError):sanitize(b'x'*(MAX_BYTES+1))
        with self.assertRaises(WinterError):owned_photo(self.db,1,'../../static/file')
        with patch.dict(os.environ,{'WINTER_PRIVATE_MEDIA_DIR':''}):
            with self.assertRaises(WinterError):private_root()
        from pathlib import Path
        public=Path(__file__).resolve().parents[1]/'static'
        with patch.dict(os.environ,{'WINTER_PRIVATE_MEDIA_DIR':str(public)}):
            with self.assertRaises(WinterError):private_root()
    def test_upload_gated_and_cutoff_cannot_change_photo(self):
        with self.assertRaises(WinterError):store_photo(self.db,1,picture(),self.now)
        self.wake()
        photo_id,_=store_photo(self.db,1,picture(),self.now)
        with self.assertRaises(WinterError):
            with self.db.begin_nested():save_card(self.db,2,1,'Stolen',now=self.now,photo_id=photo_id)
        card=save_card(self.db,1,2,'Saved',now=self.now,photo_id=photo_id)['my_cards'][0]
        with self.assertRaises(WinterError):store_photo(self.db,1,picture(),CUTOFF_MS)
        with self.assertRaises(WinterError):save_card(self.db,1,2,'Late',card['id'],CUTOFF_MS,photo_id=None)

if __name__=='__main__':unittest.main()
