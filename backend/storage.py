"""講座の補足資料などのファイル保存（AWS S3、またはS3互換ストレージ）

認証情報は boto3 の標準の探し方に従う（本番はIAMロール推奨。ローカルでは AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY）。
バケットはパブリックアクセスをブロックしたまま使う。ファイルは /api/materials/{id}/file から認証付きで配信する。
"""
import asyncio
import logging
import os

import boto3
from botocore.config import Config

APP_NAME = "i-academy-lms"
_s3 = None
log = logging.getLogger(__name__)


def _bucket() -> str:
    return os.environ["S3_BUCKET"]


def _client():
    global _s3
    if _s3 is None:
        _s3 = boto3.client(
            "s3",
            region_name=os.environ.get("AWS_REGION", "ap-northeast-1"),
            endpoint_url=os.environ.get("S3_ENDPOINT_URL") or None,  # MinIO等のS3互換ストレージを使う場合のみ
            config=Config(retries={"max_attempts": 3, "mode": "standard"}),
        )
    return _s3


def init_storage():
    """起動時にバケットへ到達できるかを確認する（失敗してもアプリは起動を続ける）"""
    _client().head_bucket(Bucket=_bucket())
    log.info("S3 bucket %s is reachable", _bucket())


def _put(path: str, data: bytes, content_type: str) -> dict:
    _client().put_object(Bucket=_bucket(), Key=path, Body=data, ContentType=content_type,
                         ServerSideEncryption="AES256")
    return {"path": path, "size": len(data)}


def _get(path: str) -> tuple[bytes, str]:
    obj = _client().get_object(Bucket=_bucket(), Key=path)
    return obj["Body"].read(), obj.get("ContentType") or "application/octet-stream"


async def put_object(path: str, data: bytes, content_type: str) -> dict:
    return await asyncio.to_thread(_put, path, data, content_type)


async def get_object(path: str) -> tuple[bytes, str]:
    return await asyncio.to_thread(_get, path)
