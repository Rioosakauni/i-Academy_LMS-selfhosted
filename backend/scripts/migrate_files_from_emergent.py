"""Emergent Object Storage に保存済みの補足資料ファイルを S3 にコピーする（移行時に1回だけ実行）。
保存先のキー（storage_path）は変えないので、DBの書き換えは不要。
Emergent のキーが有効なうちに実行すること。

Usage: cd backend && EMERGENT_LLM_KEY=... python -m scripts.migrate_files_from_emergent [--yes]
"""
import argparse
import asyncio
import os
from pathlib import Path

import requests
from botocore.exceptions import ClientError
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / ".env")

from core import db  # noqa: E402
from storage import _bucket, _client  # noqa: E402

EMERGENT_STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"


def _exists(key: str) -> bool:
    try:
        _client().head_object(Bucket=_bucket(), Key=key)
        return True
    except ClientError:
        return False


async def main(yes: bool):
    materials = await db.course_materials.find(
        {"kind": "file", "storage_path": {"$exists": True}}, {"_id": 0, "id": 1, "storage_path": 1}).to_list(10000)
    todo = [m for m in materials if not _exists(m["storage_path"])]
    print(f"ファイル資料: {len(materials)}件 / S3に未コピー: {len(todo)}件")
    if not todo or not yes:
        print("コピーするには --yes を付けて実行してください" if todo else "対象なし")
        return
    key = requests.post(f"{EMERGENT_STORAGE_URL}/init", json={"emergent_key": os.environ["EMERGENT_LLM_KEY"]},
                        timeout=30).json()["storage_key"]
    ok = failed = 0
    for m in todo:
        try:
            r = requests.get(f"{EMERGENT_STORAGE_URL}/objects/{m['storage_path']}", headers={"X-Storage-Key": key}, timeout=120)
            r.raise_for_status()
            _client().put_object(Bucket=_bucket(), Key=m["storage_path"], Body=r.content, ServerSideEncryption="AES256",
                                 ContentType=r.headers.get("Content-Type", "application/octet-stream"))
            ok += 1
        except Exception as e:  # 1件の失敗で止めず、最後にまとめて報告する
            failed += 1
            print(f"失敗: {m['id']} {m['storage_path']} ({e})")
    print(f"コピー完了: {ok}件 / 失敗: {failed}件")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--yes", action="store_true")
    asyncio.run(main(ap.parse_args().yes))
