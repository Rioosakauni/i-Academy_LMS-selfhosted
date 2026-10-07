from typing import List, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator

from core import db, now, new_id, NO_ID, require_roles
from eco import (PUBLIC_CONSENT_VERSION, SHARED_ITEMS, NOT_SHARED_ITEMS, PII_ERROR, WISH_LABELS, VISIBILITY_LABELS,
                 tag_names, clean_tags, new_anon_id, pii_terms, find_pii, startup_needs, startup_public, startup_tags,
                 matched, send_interest, decline_request, get_match, list_messages, post_message, create_report)

router = APIRouter(prefix="/member", tags=["member-eco"])
member_only = require_roles("member")


class PublicProfileIn(BaseModel):
    interests: List[str] = Field(default_factory=list, max_length=15)
    internship_wish: Literal["want", "considering", "no"] = "considering"
    intro: str = Field(default="", max_length=2000)
    portfolio_type: Literal["url", "text"] = "text"
    portfolio: str = Field(default="", max_length=5000)

    @model_validator(mode="after")
    def check(self):
        self.intro, self.portfolio = self.intro.strip(), self.portfolio.strip()
        if self.portfolio_type == "url" and self.portfolio and not self.portfolio.startswith(("http://", "https://")):
            raise ValueError("portfolioのURLは http:// または https:// で始めてください")
        return self


class VisibilityIn(BaseModel):
    mode: Literal["private", "selected", "all"]
    allowed_startup_ids: List[str] = Field(default_factory=list, max_length=500)
    consent: bool = False


class MessageIn(BaseModel):
    message: str = Field(default="", max_length=1000)


class BodyIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class ReportIn(BaseModel):
    startup_id: str
    match_id: str | None = None
    reason: str = Field(min_length=1, max_length=1000)


class RatingIn(BaseModel):
    target_type: Literal["mentor", "startup"]
    ref_id: str
    stars: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=1000)

    @field_validator("comment")
    @classmethod
    def strip(cls, v: str) -> str:
        return v.strip()


async def ensure_public(uid: str) -> dict:
    p = await db.member_public_profiles.find_one({"user_id": uid}, NO_ID)
    if p:
        return p
    ts = now()
    p = {"anon_id": await new_anon_id(), "user_id": uid, "interests": [], "intro": "", "portfolio_type": "text",
         "portfolio": "", "visibility": "private", "allowed_startup_ids": [], "created_at": ts, "updated_at": ts}
    await db.member_public_profiles.insert_one(dict(p))
    return p


async def approved_startups() -> list:
    return await db.startups.find({"status": "approved"}, NO_ID).sort("org_name", 1).to_list(1000)


@router.get("/public-profile")
async def get_public_profile(user: dict = Depends(member_only)):
    p = await ensure_public(user["id"])
    interests = await db.member_interests.find_one({"user_id": user["id"]}, NO_ID) or {}
    vis = await db.visibility_settings.find_one({"user_id": user["id"]}, {"_id": 0, "history": 0}) or {}
    return {
        "anon_id": p["anon_id"], "interests": p.get("interests", []), "internship_wish": interests.get("internship_wish", "considering"),
        "intro": p.get("intro", ""), "portfolio_type": p.get("portfolio_type", "text"), "portfolio": p.get("portfolio", ""),
        "visibility": {"mode": vis.get("mode", "private"), "allowed_startup_ids": vis.get("allowed_startup_ids", []),
                       "consented_at": vis.get("consented_at"), "consent_version": vis.get("consent_version")},
        "consent": {"version": PUBLIC_CONSENT_VERSION, "shared": SHARED_ITEMS, "not_shared": NOT_SHARED_ITEMS},
        "wish_labels": WISH_LABELS, "visibility_labels": VISIBILITY_LABELS, "pii_terms": await pii_terms(user["id"]),
        "startups": [{"id": s["id"], "org_name": s["org_name"]} for s in await approved_startups()],
    }


@router.put("/public-profile")
async def save_public_profile(body: PublicProfileIn, user: dict = Depends(member_only)):
    terms = await pii_terms(user["id"])
    if find_pii(body.intro, terms) or (body.portfolio_type == "text" and find_pii(body.portfolio, terms)) or \
            (body.portfolio_type == "url" and find_pii(body.portfolio, terms)):
        raise HTTPException(422, PII_ERROR)
    await ensure_public(user["id"])
    tags, ts = await clean_tags(body.interests), now()
    await db.member_public_profiles.update_one({"user_id": user["id"]}, {"$set": {
        "interests": tags, "intro": body.intro, "portfolio_type": body.portfolio_type, "portfolio": body.portfolio, "updated_at": ts}})
    await db.member_interests.update_one({"user_id": user["id"]}, {"$set": {
        "user_id": user["id"], "interests": tags, "internship_wish": body.internship_wish, "updated_at": ts}}, upsert=True)
    return await get_public_profile(user)


@router.put("/visibility")
async def set_visibility(body: VisibilityIn, user: dict = Depends(member_only)):
    if body.mode != "private" and not body.consent:
        raise HTTPException(400, "公開するには、共有される情報への同意が必要です")
    await ensure_public(user["id"])
    valid = {s["id"] for s in await approved_startups()}
    allowed = [s for s in dict.fromkeys(body.allowed_startup_ids) if s in valid] if body.mode == "selected" else []
    ts = now()
    fields = {"user_id": user["id"], "mode": body.mode, "allowed_startup_ids": allowed, "updated_at": ts}
    entry = {"mode": body.mode, "allowed_startup_ids": allowed, "at": ts}
    if body.mode != "private":
        fields |= {"consented_at": ts, "consent_version": PUBLIC_CONSENT_VERSION}
        entry["consent_version"] = PUBLIC_CONSENT_VERSION
    await db.visibility_settings.update_one({"user_id": user["id"]}, {"$set": fields, "$push": {"history": entry}}, upsert=True)
    await db.member_public_profiles.update_one({"user_id": user["id"]}, {"$set": {
        "visibility": body.mode, "allowed_startup_ids": allowed, "updated_at": ts}})
    return {"mode": body.mode, "allowed_startup_ids": allowed, "consented_at": fields.get("consented_at")}


@router.get("/profile-views")
async def profile_views(user: dict = Depends(member_only)):
    p = await ensure_public(user["id"])
    agg = {}
    for v in await db.profile_view_logs.find({"anon_id": p["anon_id"]}, NO_ID).sort("viewed_at", -1).to_list(5000):
        a = agg.setdefault(v["startup_id"], {"startup_id": v["startup_id"], "last_viewed_at": v["viewed_at"], "count": 0})
        a["count"] += 1
    names = {s["id"]: s["org_name"] for s in await db.startups.find({"id": {"$in": list(agg)}}, NO_ID).to_list(1000)}
    return [{**a, "org_name": names.get(a["startup_id"], "（削除されたスタートアップ）")} for a in agg.values()]


async def _relations(uid: str) -> dict:
    rel = {}
    for r in await db.match_requests.find({"member_user_id": uid, "status": {"$in": ["pending", "declined"]}}, NO_ID).to_list(5000):
        if r["from_side"] == "member":
            rel.setdefault(r["startup_id"], {"relation": "sent"})
        elif r["status"] == "pending":
            rel[r["startup_id"]] = {"relation": "received", "request_id": r["id"]}
    for m in await db.matches.find({"member_user_id": uid, "status": "active"}, NO_ID).to_list(1000):
        rel[m["startup_id"]] = {"relation": "matched", "match_id": m["id"]}
    return rel


@router.get("/startups")
async def list_startups(user: dict = Depends(member_only)):
    names, p = await tag_names(), await ensure_public(user["id"])
    rel, out = await _relations(user["id"]), []
    for s in await approved_startups():
        needs = await startup_needs(s["id"])
        m = matched(p.get("interests"), startup_tags(s, needs), names)
        out.append({**startup_public(s, needs, names), "matched_tags": m, "score": len(m), **rel.get(s["id"], {"relation": None})})
    return sorted(out, key=lambda x: -x["score"])


@router.post("/startups/{sid}/interest")
async def interest_startup(sid: str, body: MessageIn, user: dict = Depends(member_only)):
    if not await db.startups.find_one({"id": sid, "status": "approved"}):
        raise HTTPException(404, "スタートアップが見つかりません")
    p = await ensure_public(user["id"])
    vis = await db.visibility_settings.find_one({"user_id": user["id"]}, NO_ID)
    if not (vis and vis.get("consented_at")) or not p.get("intro"):
        raise HTTPException(400, "先に「公開プロフィール」で自己紹介を登録し、共有への同意を行ってください")
    return await send_interest("member", user["id"], p["anon_id"], sid, body.message)


async def _org_names(ids) -> dict:
    return {s["id"]: s["org_name"] for s in await db.startups.find({"id": {"$in": list(ids)}}, NO_ID).to_list(5000)}


@router.get("/requests")
async def my_requests(user: dict = Depends(member_only)):
    rows = await db.match_requests.find({"member_user_id": user["id"], "status": {"$in": ["pending", "declined"]}}, NO_ID).sort("created_at", -1).to_list(5000)
    names = await _org_names({r["startup_id"] for r in rows})
    item = lambda r: {"id": r["id"], "startup": {"id": r["startup_id"], "org_name": names.get(r["startup_id"], "")},
                      "message": r.get("message", ""), "created_at": r["created_at"]}
    return {"received": [item(r) for r in rows if r["from_side"] == "startup" and r["status"] == "pending"],
            "sent": [item(r) for r in rows if r["from_side"] == "member"]}


@router.post("/requests/{rid}/accept")
async def accept_request(rid: str, user: dict = Depends(member_only)):
    r = await db.match_requests.find_one({"id": rid, "member_user_id": user["id"], "from_side": "startup", "status": "pending"}, NO_ID)
    if not r:
        raise HTTPException(404, "リクエストが見つかりません")
    return await send_interest("member", user["id"], r["anon_id"], r["startup_id"], "")


@router.post("/requests/{rid}/decline")
async def decline(rid: str, user: dict = Depends(member_only)):
    return await decline_request(rid, {"member_user_id": user["id"]}, "startup")


def _match_out(m: dict, names: dict) -> dict:
    return {"id": m["id"], "startup": {"id": m["startup_id"], "org_name": names.get(m["startup_id"], "")}, "status": m["status"],
            "created_at": m["created_at"], "last_message_at": m.get("last_message_at")}


@router.get("/matches")
async def my_matches(user: dict = Depends(member_only)):
    rows = await db.matches.find({"member_user_id": user["id"]}, NO_ID).sort("updated_at", -1).to_list(1000)
    names = await _org_names({m["startup_id"] for m in rows})
    return [_match_out(m, names) for m in rows]


@router.get("/matches/{mid}/messages")
async def match_messages(mid: str, user: dict = Depends(member_only)):
    m = await get_match(mid, {"member_user_id": user["id"]})
    return {"match": _match_out(m, await _org_names([m["startup_id"]])), "messages": await list_messages(mid)}


@router.post("/matches/{mid}/messages")
async def send_message(mid: str, body: BodyIn, user: dict = Depends(member_only)):
    return await post_message(await get_match(mid, {"member_user_id": user["id"]}), "member", body.body)


async def _close(mid: str, uid: str, status: str) -> dict:
    m = await get_match(mid, {"member_user_id": uid})
    if m["status"] == "active":
        await db.matches.update_one({"id": mid}, {"$set": {"status": status, "ended_by": "member", "ended_at": now(), "updated_at": now()}})
    return {"id": mid, "status": status}


@router.post("/matches/{mid}/end")
async def end_match(mid: str, user: dict = Depends(member_only)):
    return await _close(mid, user["id"], "ended")


@router.post("/matches/{mid}/block")
async def block_match(mid: str, user: dict = Depends(member_only)):
    return await _close(mid, user["id"], "blocked")


@router.post("/reports")
async def report_startup(body: ReportIn, user: dict = Depends(member_only)):
    if not await db.startups.find_one({"id": body.startup_id}):
        raise HTTPException(404, "スタートアップが見つかりません")
    if body.match_id:
        await get_match(body.match_id, {"member_user_id": user["id"], "startup_id": body.startup_id})
    p = await ensure_public(user["id"])
    return await create_report("member", user["id"], p["anon_id"], body.startup_id, body.match_id, body.reason)


async def _mentor_targets(uid: str) -> list:
    out = []
    for c in await db.consultations.find({"user_id": uid, "status": "done"}, NO_ID).sort("updated_at", -1).to_list(500):
        done = [h for h in c.get("status_history", []) if h["status"] == "done"]
        if done:
            out.append({"ref_id": c["id"], "target_id": done[-1]["by"], "done_at": done[-1]["at"], "content": c.get("content", "")[:60]})
    names = {u["id"]: u.get("name") or "メンター" for u in await db.users.find({"id": {"$in": [o["target_id"] for o in out]}}, NO_ID).to_list(500)}
    return [{**o, "target_name": names.get(o["target_id"], "メンター")} for o in out]


async def _startup_targets(uid: str) -> list:
    rows = await db.matches.find({"member_user_id": uid}, NO_ID).sort("created_at", -1).to_list(500)
    names = await _org_names({m["startup_id"] for m in rows})
    return [{"ref_id": m["id"], "target_id": m["startup_id"], "target_name": names.get(m["startup_id"], "")} for m in rows if m["startup_id"] in names]


@router.get("/rating-targets")
async def rating_targets(user: dict = Depends(member_only)):
    mine = {r["ref_id"]: r for r in await db.member_ratings.find({"member_user_id": user["id"]}, NO_ID).to_list(2000)}
    add = lambda rows: [{**r, "my_rating": mine.get(r["ref_id"])} for r in rows]
    return {"mentors": add(await _mentor_targets(user["id"])), "startups": add(await _startup_targets(user["id"]))}


@router.post("/ratings")
async def rate(body: RatingIn, user: dict = Depends(member_only)):
    targets = await (_mentor_targets if body.target_type == "mentor" else _startup_targets)(user["id"])
    t = next((x for x in targets if x["ref_id"] == body.ref_id), None)
    if not t:
        raise HTTPException(400, "評価できる対象ではありません（メンターは相談完了後、スタートアップはマッチ成立後に評価できます）")
    ts = now()
    key = {"member_user_id": user["id"], "target_type": body.target_type, "ref_id": body.ref_id}
    await db.member_ratings.update_one(key, {"$set": {"target_id": t["target_id"], "stars": body.stars, "comment": body.comment, "updated_at": ts},
                                             "$setOnInsert": {"id": new_id("mrat"), "created_at": ts,
                                                              **({"startup_id": t["target_id"]} if body.target_type == "startup" else {})}}, upsert=True)
    return {"ok": True}
