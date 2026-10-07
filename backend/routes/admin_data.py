import csv
import io
import json
import os
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from core import db, require_roles, purge_users

router = APIRouter(prefix="/admin", tags=["admin-data"])
admin_only = require_roles("admin")
EXPORTS = {
    "users": "ユーザー", "student_profiles": "メンバープロフィール", "consent_records": "同意記録",
    "learner_entries": "あなたの考え", "ai_feedbacks": "AIフィードバック", "reflections": "振り返り",
    "course_ratings": "おすすめ度", "forum_posts": "フォーラム投稿", "forum_comments": "フォーラム返信",
    "consultations": "相談", "self_assessments": "自己アセスメント", "teacher_assessments": "メンター評価",
    "deliverables": "成果物", "resources": "リソース",
}


class PurgeIn(BaseModel):
    names: List[str] = Field(default_factory=list)
    include_test_accounts: bool = False


def _cell(v):
    if isinstance(v, (dict, list)):
        return json.dumps(v, ensure_ascii=False, default=str)
    return "" if v is None else str(v)


async def _flatten_assessments(rows: list, is_self: bool) -> list:
    comps = await db.competencies.find({}, {"_id": 0, "id": 1, "name": 1}).sort("order", 1).to_list(50)
    names = {p["user_id"]: p.get("name", "") for p in await db.student_profiles.find({}, {"_id": 0, "user_id": 1, "name": 1}).to_list(10000)}
    seq, out = {}, []
    for r in rows:
        uid = r.get("user_id") if is_self else r.get("student_id")
        seq[uid] = seq.get(uid, 0) + 1
        answers = {a["competency_id"]: a for a in r.get("answers", [])}
        row = {"メンバー名": names.get(uid, ""), "実施回": seq[uid]} if is_self else {"メンバー名": names.get(uid, "")}
        row.update({k: v for k, v in r.items() if k != "answers"})
        for c in comps:
            a = answers.get(c["id"])
            row[c["name"]] = f"{a['level_order']}. {a['level_name']}" if a else ""
        out.append(row)
    return out


@router.get("/exports")
async def exports(_: dict = Depends(admin_only)):
    return [{"name": k, "label": v, "count": await db[k].count_documents({})} for k, v in EXPORTS.items()]


@router.get("/exports/{name}.csv")
async def export_csv(name: str, _: dict = Depends(admin_only)):
    if name not in EXPORTS:
        raise HTTPException(404, "対象が見つかりません")
    rows = await db[name].find({}, {"_id": 0, "password_hash": 0}).sort("created_at", 1).to_list(100000)
    if name in ("self_assessments", "teacher_assessments"):
        rows = await _flatten_assessments(rows, name == "self_assessments")
    cols = list(dict.fromkeys(k for r in rows for k in r))
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(cols)
    for r in rows:
        w.writerow([_cell(r.get(c)) for c in cols])
    return Response("\ufeff" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{name}.csv"'})


async def _targets(body: PurgeIn, user: dict) -> list:
    ids = set()
    if body.include_test_accounts:
        ids |= {u["id"] for u in await db.users.find({"is_test": True}, {"_id": 0, "id": 1}).to_list(10000)}
    names = [n.strip() for n in body.names if n.strip()]
    if names:
        ids |= {p["user_id"] for p in await db.student_profiles.find({"name": {"$in": names}}, {"_id": 0, "user_id": 1}).to_list(10000)}
    protected = {e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",")} | {user["email"]}
    users = await db.users.find({"id": {"$in": list(ids)}, "email": {"$nin": list(protected)}},
                                {"_id": 0, "id": 1, "email": 1, "is_test": 1}).to_list(10000)
    profiles = {p["user_id"]: p["name"] for p in await db.student_profiles.find(
        {"user_id": {"$in": [u["id"] for u in users]}}, {"_id": 0, "user_id": 1, "name": 1}).to_list(10000)}
    return [{**u, "name": profiles.get(u["id"])} for u in users]


@router.post("/test-data/preview")
async def preview(body: PurgeIn, user: dict = Depends(admin_only)):
    return await _targets(body, user)


@router.post("/test-data/purge")
async def purge(body: PurgeIn, user: dict = Depends(admin_only)):
    targets = await _targets(body, user)
    if not targets:
        raise HTTPException(422, "削除対象がありません")
    return {"users": len(targets), "deleted": await purge_users([t["id"] for t in targets])}
