import asyncio
import logging
import os

import requests

STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
APP_NAME = "i-academy-lms"
_storage_key = None
log = logging.getLogger(__name__)


def init_storage(force: bool = False):
    global _storage_key
    if _storage_key and not force:
        return _storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": os.environ["EMERGENT_LLM_KEY"]}, timeout=30)
    resp.raise_for_status()
    _storage_key = resp.json()["storage_key"]
    return _storage_key


def _put(path: str, data: bytes, content_type: str) -> dict:
    for attempt in (0, 1):
        resp = requests.put(f"{STORAGE_URL}/objects/{path}", data=data, timeout=120,
                            headers={"X-Storage-Key": init_storage(force=attempt == 1), "Content-Type": content_type})
        if resp.status_code != 404 or attempt:
            resp.raise_for_status()
            return resp.json()


def _get(path: str) -> tuple[bytes, str]:
    for attempt in (0, 1):
        resp = requests.get(f"{STORAGE_URL}/objects/{path}", timeout=60,
                            headers={"X-Storage-Key": init_storage(force=attempt == 1)})
        if resp.status_code != 404 or attempt:
            resp.raise_for_status()
            return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


async def put_object(path: str, data: bytes, content_type: str) -> dict:
    return await asyncio.to_thread(_put, path, data, content_type)


async def get_object(path: str) -> tuple[bytes, str]:
    return await asyncio.to_thread(_get, path)
