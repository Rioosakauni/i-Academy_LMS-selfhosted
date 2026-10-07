from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from core import db, now, new_id, get_current_user, require_roles

router = APIRouter(tags=["resources"])
manager = require_roles("mentor", "admin")
admin_only = require_roles("admin")
JST = timezone(timedelta(hours=9))
KINDS = {"event": "イベント", "lecture": "関連講義", "municipal": "自治体プログラム", "fund": "ファンド", "contest": "コンテスト"}
Kind = Literal["event", "lecture", "municipal", "fund", "contest"]
Status = Literal["published", "hidden"]


class ResourceIn(BaseModel):
    kind: Kind
    title: str = Field(min_length=1, max_length=200)
    url: str = Field(min_length=1, max_length=1000)
    organizer: str = Field(default="", max_length=200)
    summary: str = Field(default="", max_length=2000)
    target: str = Field(default="", max_length=500)
    deadline: str | None = Field(default=None, max_length=10)
    status: Status = "published"

    @field_validator("title", "organizer", "summary", "target")
    @classmethod
    def strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("url")
    @classmethod
    def valid_url(cls, v: str) -> str:
        v = v.strip()
        if not v.startswith(("http://", "https://")):
            raise ValueError("URLは http:// または https:// で始めてください")
        return v

    @field_validator("deadline")
    @classmethod
    def valid_deadline(cls, v: str | None) -> str | None:
        if not v:
            return None
        try:
            date.fromisoformat(v)
        except ValueError:
            raise ValueError("締切日は YYYY-MM-DD 形式で入力してください")
        return v


class StatusIn(BaseModel):
    status: Status


def _decorate(r: dict, today: str) -> dict:
    r["kind_label"] = KINDS.get(r["kind"], r["kind"])
    r["is_closed"] = bool(r.get("deadline")) and r["deadline"] < today
    return r


def _today() -> str:
    return datetime.now(JST).date().isoformat()


def _sort(rows: list, sort: str) -> list:
    if sort == "deadline":
        return sorted(rows, key=lambda r: (r["is_closed"], r.get("deadline") is None, r.get("deadline") or ""))
    return rows


async def _list(q: dict, kind: str | None, sort: str) -> list:
    if kind:
        if kind not in KINDS:
            raise HTTPException(422, "種別が不正です")
        q["kind"] = kind
    today = _today()
    rows = [_decorate(r, today) for r in await db.resources.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)]
    return _sort(rows, sort)


@router.get("/resources")
async def list_resources(kind: str | None = None, sort: Literal["deadline", "new"] = "deadline",
                         _: dict = Depends(get_current_user)):
    return await _list({"status": "published"}, kind, sort)


@router.get("/mentor/resources")
async def manage_list(kind: str | None = None, sort: Literal["deadline", "new"] = "new", _: dict = Depends(manager)):
    return await _list({}, kind, sort)


@router.post("/mentor/resources")
async def create_resource(body: ResourceIn, user: dict = Depends(manager)):
    ts = now()
    doc = {"id": new_id("res"), **body.model_dump(), "created_by": user["id"], "updated_by": user["id"],
           "created_at": ts, "updated_at": ts}
    await db.resources.insert_one(dict(doc))
    doc.pop("_id", None)
    return _decorate(doc, _today())


@router.put("/mentor/resources/{rid}")
async def update_resource(rid: str, body: ResourceIn, user: dict = Depends(manager)):
    res = await db.resources.update_one({"id": rid}, {"$set": {**body.model_dump(), "updated_by": user["id"], "updated_at": now()}})
    if not res.matched_count:
        raise HTTPException(404, "リソースが見つかりません")
    return _decorate(await db.resources.find_one({"id": rid}, {"_id": 0}), _today())


@router.patch("/mentor/resources/{rid}/status")
async def set_status(rid: str, body: StatusIn, user: dict = Depends(manager)):
    res = await db.resources.update_one({"id": rid}, {"$set": {"status": body.status, "updated_by": user["id"], "updated_at": now()}})
    if not res.matched_count:
        raise HTTPException(404, "リソースが見つかりません")
    return {"id": rid, "status": body.status}


@router.delete("/admin/resources/{rid}")
async def delete_resource(rid: str, _: dict = Depends(admin_only)):
    res = await db.resources.delete_one({"id": rid})
    if not res.deleted_count:
        raise HTTPException(404, "リソースが見つかりません")
    return {"ok": True}
