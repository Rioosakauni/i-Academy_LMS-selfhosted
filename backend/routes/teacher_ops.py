from typing import Dict, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from core import db, now, new_id, require_roles
from routes.teacher_insights import student_names, course_titles

router = APIRouter(prefix="/teacher", tags=["teacher-ops"])
teacher_only = require_roles("teacher", "admin")
STATUSES = {"open": "未対応", "in_progress": "対応中", "done": "完了"}


class TeacherAssessmentIn(BaseModel):
    student_id: str = Field(min_length=1, max_length=50)
    deliverable_kind: Literal["portfolio", "pitch_slide", "project_progress"]
    answers: Dict[str, str]
    comment: str = Field(default="", max_length=4000)


class StatusIn(BaseModel):
    status: Literal["open", "in_progress", "done"]


@router.post("/assessments")
async def create_assessment(body: TeacherAssessmentIn, user: dict = Depends(teacher_only)):
    if not await db.users.find_one({"id": body.student_id, "roles": "student"}):
        raise HTTPException(404, "学生が見つかりません")
    comps = {c["id"]: c for c in await db.competencies.find({"active": True}, {"_id": 0}).to_list(50)}
    levels = {lv["id"]: lv for lv in await db.rubric_levels.find({}, {"_id": 0}).to_list(20)}
    answers = {k: v for k, v in body.answers.items() if v}
    if not answers:
        raise HTTPException(422, "少なくとも1つのコンピテンシーを評価してください")
    if any(k not in comps or v not in levels for k, v in answers.items()):
        raise HTTPException(422, "評価の選択が不正です")
    latest = await db.deliverables.find_one({"user_id": body.student_id, "kind": body.deliverable_kind},
                                            {"_id": 0, "id": 1}, sort=[("created_at", -1)])
    ts = now()
    doc = {
        "id": new_id("ta"), "student_id": body.student_id, "teacher_id": user["id"], "teacher_name": user.get("name") or user["email"],
        "deliverable_kind": body.deliverable_kind, "deliverable_id": latest["id"] if latest else None,
        "answers": [{"competency_id": cid, "competency_name": comps[cid]["name"], "level_id": lid,
                     "level_order": levels[lid]["order"], "level_name": levels[lid]["name"]}
                    for cid, lid in sorted(answers.items(), key=lambda x: comps[x[0]]["order"])],
        "comment": body.comment.strip(), "created_at": ts, "updated_at": ts,
    }
    await db.teacher_assessments.insert_one(dict(doc))
    return doc


@router.get("/consultations")
async def list_consultations(status: str | None = None, _: dict = Depends(teacher_only)):
    q = {"status": status} if status else {}
    rows = await db.consultations.find(q, {"_id": 0}).sort("created_at", -1).to_list(5000)
    names, titles = await student_names(), await course_titles()
    for r in rows:
        r.update({"student_name": names.get(r["user_id"], "（未設定）"), "course_title": titles.get(r.get("course_id")),
                  "status_label": STATUSES[r["status"]]})
    return rows


@router.patch("/consultations/{cid}")
async def update_consultation(cid: str, body: StatusIn, user: dict = Depends(teacher_only)):
    ts = now()
    res = await db.consultations.update_one({"id": cid}, {
        "$set": {"status": body.status, "updated_at": ts},
        "$push": {"status_history": {"status": body.status, "at": ts, "by": user["id"]}}})
    if not res.matched_count:
        raise HTTPException(404, "相談が見つかりません")
    return {"id": cid, "status": body.status, "status_label": STATUSES[body.status]}
