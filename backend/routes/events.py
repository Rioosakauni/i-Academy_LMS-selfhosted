from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from core import db, now, new_id, get_current_user, require_roles

router = APIRouter(tags=["events"])
admin_only = require_roles("admin")


class EventIn(BaseModel):
    kind: Literal["event", "lecture"]
    title: str = Field(min_length=1, max_length=200)
    url: str = Field(min_length=1, max_length=1000)
    description: str = Field(default="", max_length=500)

    @field_validator("url")
    @classmethod
    def valid_url(cls, v: str) -> str:
        v = v.strip()
        if not v.startswith(("http://", "https://")):
            raise ValueError("URLは http:// または https:// で始めてください")
        return v


@router.get("/events")
async def list_events(_: dict = Depends(get_current_user)):
    return await db.events_links.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@router.post("/admin/events")
async def create_event(body: EventIn, user: dict = Depends(admin_only)):
    ts = now()
    doc = {"id": new_id("evt"), **body.model_dump(), "created_by": user["id"], "created_at": ts, "updated_at": ts}
    await db.events_links.insert_one(dict(doc))
    return doc


@router.delete("/admin/events/{eid}")
async def delete_event(eid: str, _: dict = Depends(admin_only)):
    res = await db.events_links.delete_one({"id": eid})
    if not res.deleted_count:
        raise HTTPException(404, "見つかりません")
    return {"ok": True}
