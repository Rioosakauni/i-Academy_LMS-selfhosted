from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from core import db, now, new_id, NO_ID, require_roles
from eco import get_match
from routes.startup import approved

STATUS_LABELS = {"scheduling": "面談調整中", "interning": "インターン中", "continued": "継続", "ended": "終了"}
member_only = require_roles("member")


class StartIn(BaseModel):
    start_date: str = Field(max_length=10)
    period: str = Field(min_length=1, max_length=100)

    @field_validator("start_date")
    @classmethod
    def valid_date(cls, v: str) -> str:
        try:
            date.fromisoformat(v)
        except ValueError:
            raise ValueError("開始日は YYYY-MM-DD 形式で入力してください")
        return v


class DecisionIn(BaseModel):
    decision: Literal["continue", "end"]


class FeedbackIn(BaseModel):
    comment: str = Field(default="", max_length=2000)


async def set_status(iid: str, status: str, side: str, extra: dict | None = None) -> None:
    ts = now()
    await db.internships.update_one({"id": iid}, {"$set": {"status": status, "updated_at": ts, **(extra or {})}})
    await db.internship_status_history.insert_one({"id": new_id("ish"), "internship_id": iid, "status": status, "changed_by": side, "at": ts})


async def internship_view(i: dict, side: str | None) -> dict:
    """side=None => staff view (both decisions and comments)."""
    hist = await db.internship_status_history.find({"internship_id": i["id"]}, NO_ID).sort("at", 1).to_list(100)
    fbs = {f["side"]: f for f in await db.internship_feedbacks.find({"internship_id": i["id"]}, NO_ID).to_list(10)}
    dec = i.get("decisions", {})
    out = {"id": i["id"], "status": i["status"], "status_label": STATUS_LABELS[i["status"]], "start_date": i.get("start_date"),
           "period": i.get("period", ""), "history": [{"status": h["status"], "label": STATUS_LABELS[h["status"]], "at": h["at"]} for h in hist]}
    fb = lambda s: {"comment": fbs[s]["comment"], "updated_at": fbs[s]["updated_at"]} if s in fbs else None
    if side is None:
        return {**out, "decisions": dec, "feedbacks": {"member": fb("member"), "startup": fb("startup")}}
    other = "startup" if side == "member" else "member"
    return {**out, "my_decision": dec.get(side), "other_decided": bool(dec.get(other)), "feedbacks": {"mine": fb(side), "other": fb(other)}}


def build(side: str, prefix: str, owner_dep) -> APIRouter:
    r = APIRouter(prefix=prefix, tags=[f"{side}-internships"])

    async def own(iid: str, owner: dict) -> dict:
        i = await db.internships.find_one({"id": iid, **owner}, NO_ID)
        if not i:
            raise HTTPException(404, "インターンが見つかりません")
        return i

    @r.get("/matches/{mid}/internship")
    async def get_internship(mid: str, owner: dict = Depends(owner_dep)):
        await get_match(mid, owner)
        i = await db.internships.find_one({"match_id": mid}, NO_ID, sort=[("created_at", -1)])
        return {"internship": await internship_view(i, side) if i else None}

    @r.post("/matches/{mid}/internship")
    async def create_internship(mid: str, owner: dict = Depends(owner_dep)):
        m = await get_match(mid, owner)
        if m["status"] != "active":
            raise HTTPException(400, "この会話は終了しています")
        if await db.internships.find_one({"match_id": mid, "status": {"$ne": "ended"}}):
            raise HTTPException(409, "進行中のインターンがあります")
        ts = now()
        doc = {"id": new_id("intern"), "match_id": mid, "member_user_id": m["member_user_id"], "anon_id": m["anon_id"],
               "startup_id": m["startup_id"], "status": "scheduling", "decisions": {}, "created_at": ts, "updated_at": ts}
        await db.internships.insert_one(dict(doc))
        await db.internship_status_history.insert_one({"id": new_id("ish"), "internship_id": doc["id"], "status": "scheduling", "changed_by": side, "at": ts})
        return {"internship": await internship_view(doc, side)}

    @r.post("/internships/{iid}/start")
    async def start(iid: str, body: StartIn, owner: dict = Depends(owner_dep)):
        i = await own(iid, owner)
        if i["status"] != "scheduling":
            raise HTTPException(400, "面談調整中のときだけ開始できます")
        await set_status(iid, "interning", side, {"start_date": body.start_date, "period": body.period.strip(), "decisions": {}})
        return {"internship": await internship_view(await own(iid, owner), side)}

    @r.post("/internships/{iid}/decision")
    async def decide(iid: str, body: DecisionIn, owner: dict = Depends(owner_dep)):
        i = await own(iid, owner)
        if i["status"] not in ("interning", "continued"):
            raise HTTPException(400, "インターン中のときだけ選択できます")
        dec = {**i.get("decisions", {}), side: body.decision}
        if body.decision == "end":
            await set_status(iid, "ended", side, {"decisions": dec, "ended_at": now()})
        elif dec.get("member") == "continue" and dec.get("startup") == "continue":
            await set_status(iid, "continued", side, {"decisions": {}})
        else:
            await db.internships.update_one({"id": iid}, {"$set": {"decisions": dec, "updated_at": now()}})
        return {"internship": await internship_view(await own(iid, owner), side)}

    @r.put("/internships/{iid}/feedback")
    async def feedback(iid: str, body: FeedbackIn, owner: dict = Depends(owner_dep)):
        i = await own(iid, owner)
        if i["status"] != "ended":
            raise HTTPException(400, "終了したインターンにだけコメントできます")
        ts = now()
        await db.internship_feedbacks.update_one({"internship_id": iid, "side": side}, {
            "$set": {"comment": body.comment.strip(), "updated_at": ts},
            "$setOnInsert": {"id": new_id("ifb"), "internship_id": iid, "side": side, "startup_id": i["startup_id"],
                             "member_user_id": i["member_user_id"], "created_at": ts}}, upsert=True)
        return {"internship": await internship_view(i, side)}

    return r


async def member_owner(user: dict = Depends(member_only)) -> dict:
    return {"member_user_id": user["id"]}


async def startup_owner(s: dict = Depends(approved)) -> dict:
    return {"startup_id": s["id"]}


member_router = build("member", "/member", member_owner)
startup_router = build("startup", "/startup", startup_owner)
