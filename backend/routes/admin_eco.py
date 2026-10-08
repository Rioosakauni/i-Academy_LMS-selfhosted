from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from core import db, now, new_id, NO_ID, get_current_user, require_roles
from eco import delete_startup_cascade, list_messages
from routes.internships import internship_view

router = APIRouter(tags=["admin-eco"])
admin_only = require_roles("admin")
staff = require_roles("mentor", "admin")
STATUS_LABELS = {"pending": "審査中", "approved": "承認済み", "rejected": "非承認", "suspended": "一時停止中"}


class TagIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    active: bool = True


class StartupStatusIn(BaseModel):
    status: Literal["pending", "approved", "rejected", "suspended"]


class ReportStatusIn(BaseModel):
    status: Literal["open", "resolved"]


@router.get("/tags")
async def list_tags(_: dict = Depends(get_current_user)):
    rows = await db.tags.find({"active": True}, NO_ID).sort("order", 1).to_list(500)
    return [{"id": t["id"], "name": t["name"], "order": t["order"], "active": t["active"]} for t in rows]


@router.get("/admin/tags")
async def admin_tags(_: dict = Depends(admin_only)):
    rows = await db.tags.find({}, NO_ID).sort("order", 1).to_list(500)
    return [{"id": t["id"], "name": t["name"], "order": t["order"], "active": t["active"]} for t in rows]


@router.post("/admin/tags")
async def add_tag(body: TagIn, _: dict = Depends(admin_only)):
    name = body.name.strip()
    if await db.tags.find_one({"name": name}):
        raise HTTPException(409, "同じ名前のタグがあります")
    last = await db.tags.find_one({}, sort=[("order", -1)])
    doc = {"id": new_id("tag"), "name": name, "active": body.active, "order": (last["order"] + 1) if last else 1, "created_at": now()}
    await db.tags.insert_one(dict(doc))
    doc.pop("_id", None)
    return doc


@router.put("/admin/tags/{tid}")
async def update_tag(tid: str, body: TagIn, _: dict = Depends(admin_only)):
    name = body.name.strip()
    if await db.tags.find_one({"name": name, "id": {"$ne": tid}}):
        raise HTTPException(409, "同じ名前のタグがあります")
    if not (await db.tags.update_one({"id": tid}, {"$set": {"name": name, "active": body.active, "updated_at": now()}})).matched_count:
        raise HTTPException(404, "タグが見つかりません")
    return {"ok": True}


@router.get("/admin/startups")
async def admin_startups(_: dict = Depends(admin_only)):
    rows = await db.startups.find({}, NO_ID).sort("applied_at", -1).to_list(2000)
    emails = {u["id"]: u["email"] for u in await db.users.find({"id": {"$in": [r["user_id"] for r in rows]}}, NO_ID).to_list(2000)}
    names = {t["id"]: t["name"] for t in await db.tags.find({}, NO_ID).to_list(500)}
    out = []
    for r in rows:
        needs = await db.startup_needs.count_documents({"startup_id": r["id"]})
        out.append({**r, "email": emails.get(r["user_id"], ""), "status_label": STATUS_LABELS[r["status"]], "needs_count": needs,
                    "domain_names": [names[t] for t in r.get("domains", []) if t in names]})
    return out


@router.patch("/admin/startups/{sid}/status")
async def set_startup_status(sid: str, body: StartupStatusIn, _: dict = Depends(admin_only)):
    ts = now()
    extra = {"approved_at": ts} if body.status == "approved" else {}
    if not (await db.startups.update_one({"id": sid}, {"$set": {"status": body.status, "updated_at": ts, **extra}})).matched_count:
        raise HTTPException(404, "スタートアップが見つかりません")
    return {"id": sid, "status": body.status, "status_label": STATUS_LABELS[body.status]}


@router.delete("/admin/startups/{sid}")
async def delete_startup(sid: str, _: dict = Depends(admin_only)):
    s = await db.startups.find_one({"id": sid}, NO_ID)
    if not s:
        raise HTTPException(404, "スタートアップが見つかりません")
    await delete_startup_cascade([sid])
    await db.users.update_one({"id": s["user_id"]}, {"$pull": {"roles": "startup"}})
    await db.user_sessions.delete_many({"user_id": s["user_id"]})
    return {"ok": True}


@router.get("/admin/reports")
async def admin_reports(_: dict = Depends(admin_only)):
    rows = await db.reports.find({}, NO_ID).sort("created_at", -1).to_list(2000)
    orgs = {s["id"]: s for s in await db.startups.find({"id": {"$in": [r["startup_id"] for r in rows]}}, NO_ID).to_list(2000)}
    members = {p["user_id"]: p["name"] for p in await db.student_profiles.find(
        {"user_id": {"$in": [r["member_user_id"] for r in rows]}}, {"_id": 0, "user_id": 1, "name": 1}).to_list(2000)}
    matches = {m["id"]: m["status"] for m in await db.matches.find({"id": {"$in": [r["match_id"] for r in rows if r.get("match_id")]}}, NO_ID).to_list(2000)}
    return [{**{k: v for k, v in r.items() if k != "_id"}, "org_name": orgs.get(r["startup_id"], {}).get("org_name", "（削除済み）"),
             "startup_status": orgs.get(r["startup_id"], {}).get("status"), "member_name": members.get(r["member_user_id"], ""),
             "match_status": matches.get(r.get("match_id"))} for r in rows]


@router.get("/admin/reports/{rid}/messages")
async def report_messages(rid: str, _: dict = Depends(admin_only)):
    r = await db.reports.find_one({"id": rid}, NO_ID)
    if not r or not r.get("match_id"):
        raise HTTPException(404, "通報された会話がありません")
    return await list_messages(r["match_id"])


@router.patch("/admin/reports/{rid}")
async def set_report_status(rid: str, body: ReportStatusIn, _: dict = Depends(admin_only)):
    if not (await db.reports.update_one({"id": rid}, {"$set": {"status": body.status, "updated_at": now()}})).matched_count:
        raise HTTPException(404, "通報が見つかりません")
    return {"ok": True}


@router.post("/admin/matches/{mid}/stop")
async def stop_match(mid: str, _: dict = Depends(admin_only)):
    if not (await db.matches.update_one({"id": mid}, {"$set": {"status": "stopped", "ended_by": "admin", "ended_at": now(), "updated_at": now()}})).matched_count:
        raise HTTPException(404, "マッチが見つかりません")
    return {"ok": True}


@router.get("/mentor/members/{uid}/eco")
async def member_eco_status(uid: str, _: dict = Depends(staff)):
    """Matching / internship status of a member for mentors & admins (message bodies excluded)."""
    matches = await db.matches.find({"member_user_id": uid}, NO_ID).sort("created_at", -1).to_list(500)
    orgs = {s["id"]: s["org_name"] for s in await db.startups.find({"id": {"$in": [m["startup_id"] for m in matches]}}, NO_ID).to_list(500)}
    out = []
    for m in matches:
        ins = await db.internships.find({"match_id": m["id"]}, NO_ID).sort("created_at", -1).to_list(50)
        out.append({"id": m["id"], "org_name": orgs.get(m["startup_id"], "（削除済み）"), "status": m["status"], "created_at": m["created_at"],
                    "internships": [await internship_view(i, None) for i in ins]})
    pending = await db.match_requests.count_documents({"member_user_id": uid, "status": "pending"})
    return {"matches": out, "pending_requests": pending}


@router.get("/mentor/member-ratings")
async def member_ratings(_: dict = Depends(staff)):
    rows = await db.member_ratings.find({}, NO_ID).sort("updated_at", -1).to_list(5000)
    members = {p["user_id"]: p["name"] for p in await db.student_profiles.find({}, {"_id": 0, "user_id": 1, "name": 1}).to_list(10000)}
    mentors = {u["id"]: u.get("name") or u["email"] for u in await db.users.find(
        {"id": {"$in": [r["target_id"] for r in rows if r["target_type"] == "mentor"]}}, NO_ID).to_list(2000)}
    orgs = {s["id"]: s["org_name"] for s in await db.startups.find({}, NO_ID).to_list(2000)}
    return [{"id": r["id"], "member_name": members.get(r["member_user_id"], ""), "target_type": r["target_type"],
             "target_id": r["target_id"], "target_name": (mentors if r["target_type"] == "mentor" else orgs).get(r["target_id"], ""),
             "stars": r["stars"], "comment": r.get("comment", ""), "updated_at": r["updated_at"]} for r in rows]
