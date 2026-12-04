"""Public, non-secret runtime switches, loaded before the frontend module."""
import json
import os
from fastapi import APIRouter,HTTPException
from fastapi.responses import Response

def winter_enabled():
    # This release launches winter for everyone; operators can roll back with 0.
    return os.getenv('WINTER_EVENT_ENABLED','1')=='1'

def public_config():
    winter=winter_enabled()
    return {'winter_event':winter,'winter_cards':winter and os.getenv('WINTER_CARDS_ENABLED','0')=='1'}

def require_theme_change():
    if winter_enabled():
        raise HTTPException(409,'Во время зимнего ивента новогоднее оформление включено для всех')

router=APIRouter()
@router.get('/api/runtime-config.js')
def runtime_config():
    return Response('window.__YAB_CONFIG__='+json.dumps(public_config())+';',media_type='application/javascript',headers={'Cache-Control':'no-store'})
