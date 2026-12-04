"""Shared Cloudinary credentials; never return these values through API responses."""
import os
import re

def credentials():
    cloud=os.getenv('CLOUDINARY_CLOUD_NAME','').strip()
    key=os.getenv('CLOUDINARY_API_KEY','').strip()
    secret=os.getenv('CLOUDINARY_API_SECRET','').strip()
    return (cloud,key,secret) if re.fullmatch(r'[a-zA-Z0-9_-]+',cloud) and key and secret else None
