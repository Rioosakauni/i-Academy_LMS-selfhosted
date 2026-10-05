from typing import Dict, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from core import db, now, new_id, require_roles

router = APIRouter(prefix="/student", tags=["student-records"])
student_only = require_roles("student")
DELIVERABLE_KINDS = {"portfolio": "portfolio作成", "pitch_slide": "i-challenge pitch slide作成",
                     "project_progress": "i-challenge プロジェクト進捗"}
CONSULT_MODES = {"online": "オンライン面談", "offline": "対面面談"}


class ConsultIn(BaseModel):
    course_id: str | None = Field(default=None, max_length=50)
    mode: Literal["online", "offline"]
    content: str = Field(min_length=1, max_length=4000)

    @field_validator("content")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("相談内容を入力してください")
        return v.strip()


class AssessmentIn(BaseModel):
    answers: Dict[str, str]


class DeliverableIn(BaseModel):
    kind: Literal["portfolio", "pitch_slide", "project_progress"]
    url: str = Field(default="", max_length=1000)
    text: str = Field(default="", max_length=8000)

    @field_validator("url")
    @classmethod
    def valid_url(cls, v: str) -> str:
        v = v.strip()
        if v and not v.startswith(("http://", "https://")):
            raise ValueError("URLは http:// または https:// で始めてください")
        return v


@router.post("/consultations")
async def create_consultation(body: ConsultIn, user: dict = Depends(student_only)):
    if body.course_id and not await db.courses.find_one({"id": body.course_id}):
        raise HTTPException(422, "講座が見つかりません")
    ts = now()
    doc = {"id": new_id("cons"), "user_id": user["id"], "course_id": body.course_id, "mode": body.mode,
           "mode_label": CONSULT_MODES[body.mode], "content": body.content, "status": "open",
           "status_history": [{"status": "open", "at": ts, "by": user["id"]}], "created_at": ts, "updated_at": ts}
    await db.consultations.insert_one(dict(doc))
    return doc


@router.get("/consultations")
async def my_consultations(user: dict = Depends(student_only)):
    return await db.consultations.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)


@router.post("/self-assessments")
async def create_assessment(body: AssessmentIn, user: dict = Depends(student_only)):
    comps = await db.competencies.find({"active": True}, {"_id": 0}).sort("order", 1).to_list(50)
    levels = {lv["id"]: lv for lv in await db.rubric_levels.find({}, {"_id": 0}).to_list(20)}
    missing = [c["name"] for c in comps if c["id"] not in body.answers]
    if missing:
        raise HTTPException(422, f"未回答のコンピテンシーがあります：{'、'.join(missing)}")
    if any(body.answers[c["id"]] not in levels for c in comps):
        raise HTTPException(422, "段階の選択が不正です")
    ts = now()
    answers = [{"competency_id": c["id"], "competency_name": c["name"], "level_id": body.answers[c["id"]],
                "level_order": levels[body.answers[c["id"]]]["order"], "level_name": levels[body.answers[c["id"]]]["name"]}
               for c in comps]
    doc = {"id": new_id("sa"), "user_id": user["id"], "answers": answers, "created_at": ts, "updated_at": ts}
    await db.self_assessments.insert_one(dict(doc))
    return doc


@router.get("/self-assessments")
async def my_assessments(user: dict = Depends(student_only)):
    return await db.self_assessments.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", 1).to_list(1000)


@router.post("/deliverables")
async def save_deliverable(body: DeliverableIn, user: dict = Depends(student_only)):
    if not body.url and not body.text.strip():
        raise HTTPException(422, "URLまたはテキストを入力してください")
    ts = now()
    doc = {"id": new_id("dlv"), "user_id": user["id"], "kind": body.kind, "kind_label": DELIVERABLE_KINDS[body.kind],
           "url": body.url, "text": body.text.strip(), "created_at": ts, "updated_at": ts}
    await db.deliverables.insert_one(dict(doc))
    return doc


@router.get("/deliverables")
async def my_deliverables(user: dict = Depends(student_only)):
    history = await db.deliverables.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [{"kind": k, "label": label, "latest": next((h for h in history if h["kind"] == k), None),
             "versions": sum(1 for h in history if h["kind"] == k)} for k, label in DELIVERABLE_KINDS.items()]
