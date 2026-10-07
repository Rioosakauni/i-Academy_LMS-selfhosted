from typing import List, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from core import db, now, new_id, NO_ID, get_current_user, require_roles
from eco import (tag_names, clean_tags, named, public_member, startup_needs, startup_tags, matched, send_interest,
                 decline_request, get_match, list_messages, post_message, create_report)
from routes.auth import build_me

router = APIRouter(prefix="/startup", tags=["startup"])
startup_role = require_roles("startup")
STATUS_LABELS = {"pending": "審査中", "approved": "承認済み", "rejected": "非承認", "suspended": "一時停止中"}
# Startup-facing endpoints read ONLY: startups, startup_needs, member_public_profiles, match_requests, matches,
# messages, profile_view_logs, member_ratings. Never student_profiles or any learning data.
PUBLIC_PROJECTION = {"_id": 0, "anon_id": 1, "interests": 1, "intro": 1, "portfolio_type": 1, "portfolio": 1}


class StartupIn(BaseModel):
    org_name: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1, max_length=3000)
    domains: List[str] = Field(default_factory=list, max_length=15)
    location: str = Field(default="", max_length=100)
    website: str = Field(default="", max_length=500)
    recruiting_status: Literal["open", "closed"] = "open"

    @field_validator("org_name", "description", "location", "website")
    @classmethod
    def strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("website")
    @classmethod
    def valid_url(cls, v: str) -> str:
        if v and not v.startswith(("http://", "https://")):
            raise ValueError("WebサイトのURLは http:// または https:// で始めてください")
        return v


class NeedIn(BaseModel):
    role: str = Field(min_length=1, max_length=100)
    skills: List[str] = Field(default_factory=list, max_length=15)
    internship_period: str = Field(default="", max_length=100)
    workload: str = Field(default="", max_length=100)
    is_open: bool = True


class MessageIn(BaseModel):
    message: str = Field(default="", max_length=1000)


class BodyIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class ReportIn(BaseModel):
    anon_id: str
    match_id: str | None = None
    reason: str = Field(min_length=1, max_length=1000)


async def my_startup(user: dict) -> dict | None:
    s = await db.startups.find_one({"user_id": user["id"]}, NO_ID)
    return {k: v for k, v in s.items() if k != "_id"} if s else None


async def editable(user: dict = Depends(startup_role)) -> dict:
    s = await my_startup(user)
    if not s or s["status"] == "suspended":
        raise HTTPException(403, "このアカウントは現在利用できません")
    return s


async def approved(user: dict = Depends(startup_role)) -> dict:
    s = await my_startup(user)
    if not s or s["status"] != "approved":
        raise HTTPException(403, "管理者の承認後に利用できます")
    return s


@router.get("/me")
async def startup_me(user: dict = Depends(get_current_user)):
    s = await my_startup(user)
    if not s:
        return {"startup": None, "needs": [], "can_apply": "member" not in user["roles"]}
    return {"startup": {**s, "status_label": STATUS_LABELS[s["status"]]}, "needs": await startup_needs(s["id"]), "can_apply": False}


@router.post("/apply")
async def apply(body: StartupIn, user: dict = Depends(get_current_user)):
    if "member" in user["roles"]:
        raise HTTPException(409, "メンバーのアカウントではスタートアップの申請はできません。別のアカウントで申請してください")
    if await my_startup(user):
        raise HTTPException(409, "すでに申請済みです")
    ts = now()
    doc = {"id": new_id("stu"), "user_id": user["id"], **body.model_dump(), "domains": await clean_tags(body.domains),
           "status": "pending", "applied_at": ts, "created_at": ts, "updated_at": ts}
    await db.startups.insert_one(dict(doc))
    roles = list(dict.fromkeys(["startup"] + [r for r in (await db.users.find_one({"id": user["id"]}))["roles"]]))
    await db.users.update_one({"id": user["id"]}, {"$set": {"roles": roles, "updated_at": ts}})
    user["roles"] = list(dict.fromkeys(["startup"] + user["roles"]))
    return await build_me(user)


@router.put("/me")
async def update_me(body: StartupIn, s: dict = Depends(editable)):
    await db.startups.update_one({"id": s["id"]}, {"$set": {**body.model_dump(), "domains": await clean_tags(body.domains), "updated_at": now()}})
    return {"ok": True}


@router.post("/needs")
async def add_need(body: NeedIn, s: dict = Depends(editable)):
    ts = now()
    doc = {"id": new_id("need"), "startup_id": s["id"], **body.model_dump(), "skills": await clean_tags(body.skills), "created_at": ts, "updated_at": ts}
    await db.startup_needs.insert_one(dict(doc))
    doc.pop("_id", None)
    return doc


@router.put("/needs/{nid}")
async def update_need(nid: str, body: NeedIn, s: dict = Depends(editable)):
    res = await db.startup_needs.update_one({"id": nid, "startup_id": s["id"]}, {"$set": {
        **body.model_dump(), "skills": await clean_tags(body.skills), "updated_at": now()}})
    if not res.matched_count:
        raise HTTPException(404, "必要人材が見つかりません")
    return {"ok": True}


@router.delete("/needs/{nid}")
async def delete_need(nid: str, s: dict = Depends(editable)):
    if not (await db.startup_needs.delete_one({"id": nid, "startup_id": s["id"]})).deleted_count:
        raise HTTPException(404, "必要人材が見つかりません")
    return {"ok": True}


async def _visible_query(sid: str) -> dict:
    related = {r["anon_id"] for r in await db.match_requests.find({"startup_id": sid, "from_side": "member"}, {"_id": 0, "anon_id": 1}).to_list(5000)}
    related |= {m["anon_id"] for m in await db.matches.find({"startup_id": sid}, {"_id": 0, "anon_id": 1}).to_list(5000)}
    return {"$or": [{"visibility": "all"}, {"visibility": "selected", "allowed_startup_ids": sid}, {"anon_id": {"$in": list(related)}}]}


async def _relations(sid: str) -> dict:
    rel = {}
    for r in await db.match_requests.find({"startup_id": sid, "status": {"$in": ["pending", "declined"]}}, NO_ID).to_list(5000):
        if r["from_side"] == "startup":
            rel.setdefault(r["anon_id"], {"relation": "sent"})
        elif r["status"] == "pending":
            rel[r["anon_id"]] = {"relation": "received", "request_id": r["id"]}
    for m in await db.matches.find({"startup_id": sid, "status": "active"}, NO_ID).to_list(1000):
        rel[m["anon_id"]] = {"relation": "matched", "match_id": m["id"]}
    return rel


@router.get("/members")
async def list_members(s: dict = Depends(approved)):
    names, needs = await tag_names(), await startup_needs(s["id"])
    tags, rel = startup_tags(s, needs), await _relations(s["id"])
    rows = await db.member_public_profiles.find(await _visible_query(s["id"]), PUBLIC_PROJECTION).to_list(5000)
    out = []
    for p in rows:
        m = matched(p.get("interests"), tags, names)
        out.append({**public_member(p, names), "matched_tags": m, "score": len(m), **rel.get(p["anon_id"], {"relation": None})})
    return sorted(out, key=lambda x: -x["score"])


@router.get("/members/{anon_id}")
async def member_detail(anon_id: str, s: dict = Depends(approved)):
    p = await db.member_public_profiles.find_one({"anon_id": anon_id, **(await _visible_query(s["id"]))}, PUBLIC_PROJECTION)
    if not p:
        raise HTTPException(404, "公開されているメンバーが見つかりません")
    await db.profile_view_logs.insert_one({"id": new_id("view"), "startup_id": s["id"], "anon_id": anon_id, "viewed_at": now()})
    names = await tag_names()
    m = matched(p.get("interests"), startup_tags(s, await startup_needs(s["id"])), names)
    return {**public_member(p, names), "matched_tags": m, **(await _relations(s["id"])).get(anon_id, {"relation": None})}


async def _member_uid(anon_id: str, sid: str) -> str:
    p = await db.member_public_profiles.find_one({"anon_id": anon_id, **(await _visible_query(sid))}, {"_id": 0, "user_id": 1})
    if not p:
        raise HTTPException(404, "公開されているメンバーが見つかりません")
    return p["user_id"]


@router.post("/members/{anon_id}/interest")
async def interest_member(anon_id: str, body: MessageIn, s: dict = Depends(approved)):
    return await send_interest("startup", await _member_uid(anon_id, s["id"]), anon_id, s["id"], body.message)


@router.get("/requests")
async def my_requests(s: dict = Depends(approved)):
    rows = await db.match_requests.find({"startup_id": s["id"], "status": {"$in": ["pending", "declined"]}}, NO_ID).sort("created_at", -1).to_list(5000)
    item = lambda r: {"id": r["id"], "anon_id": r["anon_id"], "message": r.get("message", ""), "created_at": r["created_at"]}
    return {"received": [item(r) for r in rows if r["from_side"] == "member" and r["status"] == "pending"],
            "sent": [item(r) for r in rows if r["from_side"] == "startup"]}


@router.post("/requests/{rid}/accept")
async def accept_request(rid: str, s: dict = Depends(approved)):
    r = await db.match_requests.find_one({"id": rid, "startup_id": s["id"], "from_side": "member", "status": "pending"}, NO_ID)
    if not r:
        raise HTTPException(404, "リクエストが見つかりません")
    return await send_interest("startup", r["member_user_id"], r["anon_id"], s["id"], "")


@router.post("/requests/{rid}/decline")
async def decline(rid: str, s: dict = Depends(approved)):
    return await decline_request(rid, {"startup_id": s["id"]}, "member")


def _match_out(m: dict) -> dict:
    return {"id": m["id"], "anon_id": m["anon_id"], "status": "active" if m["status"] == "active" else "ended",
            "created_at": m["created_at"], "last_message_at": m.get("last_message_at")}


@router.get("/matches")
async def my_matches(s: dict = Depends(approved)):
    return [_match_out(m) for m in await db.matches.find({"startup_id": s["id"]}, NO_ID).sort("updated_at", -1).to_list(1000)]


@router.get("/matches/{mid}/messages")
async def match_messages(mid: str, s: dict = Depends(approved)):
    m = await get_match(mid, {"startup_id": s["id"]})
    return {"match": _match_out(m), "messages": await list_messages(mid)}


@router.post("/matches/{mid}/messages")
async def send_message(mid: str, body: BodyIn, s: dict = Depends(approved)):
    return await post_message(await get_match(mid, {"startup_id": s["id"]}), "startup", body.body)


@router.post("/reports")
async def report_member(body: ReportIn, s: dict = Depends(approved)):
    if body.match_id:
        await get_match(body.match_id, {"startup_id": s["id"], "anon_id": body.anon_id})
    await create_report("startup", await _member_uid(body.anon_id, s["id"]), body.anon_id, s["id"], body.match_id, body.reason)
    return {"ok": True}


@router.get("/ratings")
async def my_ratings(s: dict = Depends(editable)):
    rows = await db.member_ratings.find({"target_type": "startup", "target_id": s["id"]}, NO_ID).sort("updated_at", -1).to_list(1000)
    return [{"stars": r["stars"], "comment": r.get("comment", ""), "updated_at": r["updated_at"]} for r in rows]


@router.get("/tags-view")
async def tags_view(s: dict = Depends(editable)):
    names = await tag_names()
    return {"domains": named(s.get("domains"), names)}
