import os
os.environ['DATABASE_URL']='sqlite:///:memory:'
import io
import json
import unittest
import urllib.parse
from unittest.mock import patch,MagicMock
from PIL import Image
from sqlalchemy import create_engine,select,func
from sqlalchemy.orm import sessionmaker
from database import Base,User
from winter_models import WinterSeason,WinterPerson,WinterPhoto,WinterCloudPhoto
from winter_service import SEASON,save_card,state,WinterError
from winter_media import store_photo,owned_photo
from winter_cloudinary import CloudAsset,CloudMediaError,cloud_post

def image_bytes():
    stream=io.BytesIO();Image.new('RGB',(16,16),'red').save(stream,'JPEG');return stream.getvalue()

class WinterCloudinaryTests(unittest.TestCase):
    def setUp(self):
        self.env=patch.dict(os.environ,{'WINTER_MEDIA_BACKEND':'cloudinary','CLOUDINARY_CLOUD_NAME':'test-cloud',
            'CLOUDINARY_API_KEY':'test-key','CLOUDINARY_API_SECRET':'test-secret'})
        self.env.start();self.engine=create_engine('sqlite:///:memory:');Base.metadata.create_all(self.engine)
        self.db=sessionmaker(bind=self.engine)();self.now=1796500000000
        self.db.add_all([User(id=1,first_name='Sender'),User(id=2,first_name='Recipient'),
            WinterSeason(id=SEASON,energy=1,at_ms=self.now,unlocked=1),WinterPerson(season=SEASON,user_id=1,taps=100)])
        self.db.commit()
    def tearDown(self):self.db.close();self.engine.dispose();self.env.stop()
    def upload_response(self,config,action,fields,data=None):
        if action=='destroy':return {'result':'ok'}
        return {'public_id':fields['public_id'],'type':'authenticated','resource_type':'image','format':'jpg'}
    def test_authenticated_upload_and_sender_only_proxy(self):
        with patch('winter_cloudinary.cloud_post',side_effect=self.upload_response) as upload:
            photo_id,asset=store_photo(self.db,1,image_bytes(),self.now)
        fields=upload.call_args.args[2]
        self.assertEqual(fields['type'],'authenticated');self.assertEqual(fields['overwrite'],'false')
        self.assertTrue(fields['public_id'].startswith('yab/winter/2026/'))
        self.assertIsInstance(asset,CloudAsset)
        self.assertEqual(self.db.get(WinterCloudPhoto,photo_id).cloud_name,'test-cloud')
        save_card(self.db,1,2,'private',now=self.now,photo_id=photo_id)
        public=state(self.db,2,self.now)
        self.assertNotIn(photo_id,str(public));self.assertNotIn('cloudinary',str(public))
        with self.assertRaises(WinterError):owned_photo(self.db,2,photo_id)
        response=MagicMock();response.__enter__.return_value=response;response.read.return_value=image_bytes()
        with patch('winter_cloudinary.urllib.request.urlopen',return_value=response) as fetch:
            actual=owned_photo(self.db,1,photo_id).read_private()
        self.assertTrue(actual.startswith(b'\xff\xd8'))
        query=urllib.parse.parse_qs(urllib.parse.urlsplit(fetch.call_args.args[0]).query)
        self.assertEqual(query['type'],['authenticated']);self.assertIn('signature',query);self.assertIn('expires_at',query)
        mine=state(self.db,1,self.now)['my_cards'][0]
        self.assertNotIn('signature',str(mine));self.assertNotIn('public_id',mine)
    def test_unexpected_public_upload_is_rejected_and_cleaned(self):
        def answer(config,action,fields,data=None):
            if action=='destroy':return {'result':'ok'}
            return {'public_id':fields['public_id'],'type':'upload','resource_type':'image','format':'jpg'}
        with patch('winter_cloudinary.cloud_post',side_effect=answer) as post:
            with self.assertRaises(CloudMediaError):store_photo(self.db,1,image_bytes(),self.now)
        self.assertEqual(post.call_args.args[1],'destroy')
        self.assertEqual(post.call_args.args[2]['type'],'upload')
        self.assertEqual(self.db.scalar(select(func.count()).select_from(WinterPhoto)),0)
    def test_no_credentials_does_not_fall_back_to_public_or_disk(self):
        with patch.dict(os.environ,{'CLOUDINARY_API_SECRET':''}),patch('winter_media.photo_path') as disk:
            with self.assertRaises(CloudMediaError) as error:store_photo(self.db,1,image_bytes(),self.now)
        self.assertEqual(error.exception.status_code,503);disk.assert_not_called()
    def test_transport_never_exposes_secrets(self):
        with patch('winter_cloudinary.urllib.request.urlopen',side_effect=OSError('test-secret https://signed-url')):
            with self.assertRaises(CloudMediaError) as error:
                cloud_post(('test-cloud','test-key','test-secret'),'upload',{'type':'authenticated'},image_bytes())
        self.assertNotIn('test-secret',str(error.exception));self.assertNotIn('signed-url',str(error.exception))
    def test_existing_filesystem_mode_remains_explicit(self):
        import tempfile
        with tempfile.TemporaryDirectory() as directory,patch.dict(os.environ,{'WINTER_MEDIA_BACKEND':'filesystem','WINTER_PRIVATE_MEDIA_DIR':directory}):
            photo_id,path=store_photo(self.db,1,image_bytes(),self.now)
            self.assertTrue(path.is_file());self.assertIsNone(self.db.get(WinterCloudPhoto,photo_id))
            self.assertEqual(owned_photo(self.db,1,photo_id),path)
    def test_failed_database_commit_cleans_remote_upload(self):
        import asyncio
        from types import SimpleNamespace
        from winter_api import make_winter_router
        request=MagicMock();request.headers={'content-type':'image/jpeg'}
        async def stream():yield image_bytes()
        request.stream=stream
        database=MagicMock();database.commit.side_effect=RuntimeError('database unavailable')
        asset=CloudAsset('test-cloud','yab/winter/2026/new-photo')
        router=make_winter_router(lambda:None,lambda:None)
        upload=next(route.endpoint for route in router.routes if route.path=='/api/winter/photos' and 'POST' in route.methods)
        with patch('winter_api.store_photo',return_value=('new-photo',asset)),patch('winter_cloudinary.cloud_post',return_value={'result':'ok'}) as cleanup:
            with self.assertRaises(RuntimeError):asyncio.run(upload(request,user=SimpleNamespace(id=1),db=database))
        database.rollback.assert_called_once()
        self.assertEqual(cleanup.call_args.args[1],'destroy')
        self.assertEqual(cleanup.call_args.args[2]['type'],'authenticated')

if __name__=='__main__':unittest.main()
