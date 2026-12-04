"""Authenticated Cloudinary assets. Signed download URLs stay on the server."""
import base64
import hashlib
import json
import logging
import time
import urllib.parse
import urllib.request
from cloudinary_config import credentials
from winter_service import WinterError

logger=logging.getLogger(__name__)
MAX_DOWNLOAD=5*1024*1024

class CloudMediaError(WinterError):
    def __init__(self,message,status_code=502):
        super().__init__(message);self.status_code=status_code

def config_for(cloud=None):
    config=credentials()
    if not config or cloud is not None and config[0]!=cloud:
        raise CloudMediaError('Приватное хранилище Cloudinary ещё не настроено',503)
    return config

def signed_fields(config,fields):
    params={**fields,'timestamp':str(int(time.time()))}
    source='&'.join(f'{name}={value}' for name,value in sorted(params.items()))
    signature=hashlib.sha256((source+config[2]).encode()).hexdigest()
    return {**params,'api_key':config[1],'signature':signature}

def cloud_post(config,action,fields,data=None):
    payload=signed_fields(config,fields)
    if data is not None:payload['file']='data:image/jpeg;base64,'+base64.b64encode(data).decode('ascii')
    request=urllib.request.Request(
        f'https://api.cloudinary.com/v1_1/{config[0]}/image/{action}',
        data=urllib.parse.urlencode(payload).encode(),
        headers={'Content-Type':'application/x-www-form-urlencoded'},
    )
    try:
        with urllib.request.urlopen(request,timeout=15) as response:
            return json.loads(response.read(256*1024))
    except Exception:
        # HTTP error strings can contain credentials or signed query strings.
        raise CloudMediaError('Cloudinary временно недоступен. Попробуй снова') from None

class CloudAsset:
    def __init__(self,cloud,public_id):
        self.cloud,self.public_id=cloud,public_id
    def unlink(self,missing_ok=True,delivery_type='authenticated'):
        try:
            result=cloud_post(config_for(self.cloud),'destroy',{
                'public_id':self.public_id,'type':delivery_type,'invalidate':'true',
            })
            if result.get('result') not in ('ok','not found'):
                raise CloudMediaError('Не удалось удалить тестовую загрузку')
        except Exception:
            logger.warning('Could not clean up an uncommitted winter Cloudinary asset')
    def read_private(self):
        config=config_for(self.cloud)
        params=signed_fields(config,{
            'public_id':self.public_id,'format':'jpg','type':'authenticated',
            'expires_at':str(int(time.time())+60),
        })
        url=f'https://api.cloudinary.com/v1_1/{config[0]}/image/download?'+urllib.parse.urlencode(params)
        try:
            with urllib.request.urlopen(url,timeout=15) as response:
                data=response.read(MAX_DOWNLOAD+1)
            if len(data)>MAX_DOWNLOAD or not data.startswith(b'\xff\xd8'):
                raise ValueError()
            return data
        except Exception:
            raise CloudMediaError('Не удалось открыть фото. Попробуй снова') from None

def upload_private(photo_id,data):
    config=config_for()
    asset=CloudAsset(config[0],'yab/winter/2026/'+photo_id)
    cleanup_type='authenticated'
    try:
        result=cloud_post(config,'upload',{
            'public_id':asset.public_id,'type':'authenticated','overwrite':'false',
            'allowed_formats':'jpg,jpeg',
        },data)
        if result.get('public_id')==asset.public_id and result.get('type') in ('upload','private','authenticated'):
            cleanup_type=result['type']
        if result.get('public_id')!=asset.public_id or result.get('type')!='authenticated' or result.get('resource_type')!='image' or result.get('format') not in ('jpg','jpeg'):
            raise CloudMediaError('Хранилище не подтвердило закрытый доступ к фото')
    except Exception:
        asset.unlink(delivery_type=cleanup_type)
        raise
    return asset
