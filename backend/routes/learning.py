import json
import logging
import os
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator

from core import db, now, new_id, require_roles
from ai import system_prompt_for, build_user_message, stream_feedback

router = APIRouter(prefix="/student", tags=["learning"])
student_only = require_roles("student")
LEVELS = {30: "30%くらい", 50: "50%くらい", 80: "80%くらい", 100: "ほぼ完璧"}
AI_DAILY_LIMIT = 30
COURSE_FIELDS = {"_id": 0, "ai_prompt": 0}


class EntryIn(BaseModel):
    question_id: str = Field(min_length=1, max_length=50)
    text: str = Field(min_length=1, max_length=4000)

    @field_validator("text")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("「あなたの考え」を入力してください")
        return v.strip()


class ReflectionIn(BaseModel):
    summary: str = Field(min_length=1, max_length=4000)
    level: Literal[30, 50, 80, 100]
    rating: int = Field(ge=1, le=5)

    @field_validator("summary")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("理解したことのまとめを入力してください")
        return v.strip()


async def _course(cid: str) -> dict:
    course = await db.courses.find_one({"id": cid, "active": True}, COURSE_FIELDS)
    if not course:
        raise HTTPException(404, "講座が見つかりません")
    return course


def _question(course: dict, qid: str) -> dict:
    q = next((q for q in course.get("questions", []) if q["id"] == qid), None)
    if not q:
        raise HTTPException(422, "問いが見つかりません")
    return q


async def _progress(user_id: str) -> dict:
    pipeline = [{"$match": {"user_id": user_id}}, {"$sort": {"created_at": -1}},
                {"$group": {"_id": "$course_id", "level": {"$first": "$level"}, "count": {"$sum": 1}}}]
    return {r["_id"]: r for r in await db.reflections.aggregate(pipeline).to_list(1000)}


async def _save_entry(user_id: str, cid: str, body: EntryIn, source: str) -> dict:
    ts = now()
    doc = {"id": new_id("entry"), "user_id": user_id, "course_id": cid, "question_id": body.question_id,
           "text": body.text, "source": source, "created_at": ts, "updated_at": ts}
    await db.learner_entries.insert_one(dict(doc))
    return doc


@router.get("/courses")
async def list_courses(user: dict = Depends(student_only)):
    profile = await db.student_profiles.find_one({"user_id": user["id"]}, {"_id": 0})
    persona_id = profile["persona_id"] if profile else None
    personas = {p["id"]: p for p in await db.personas.find({}, {"_id": 0}).to_list(200)}
    progress = await _progress(user["id"])
    courses = await db.courses.find({"active": True}, {"_id": 0, "ai_prompt": 0, "questions": 0}).sort("order", 1).to_list(200)
    for c in courses:
        p = progress.get(c["id"], {})
        c.update({"recommended": c["persona_id"] == persona_id, "progress": p.get("level", 0),
                  "reflection_count": p.get("count", 0), "persona_text": personas.get(c["persona_id"], {}).get("text", "")})
    return {"persona": personas.get(persona_id), "courses": courses}


@router.get("/courses/{cid}")
async def course_detail(cid: str, user: dict = Depends(student_only)):
    course = await _course(cid)
    q = {"user_id": user["id"], "course_id": cid}
    persona = await db.personas.find_one({"id": course["persona_id"]}, {"_id": 0})
    profile = await db.student_profiles.find_one({"user_id": user["id"]}, {"_id": 0, "persona_id": 1})
    materials = await db.course_materials.find({"course_id": cid, "is_deleted": {"$ne": True}}, {"_id": 0, "storage_path": 0}).sort("created_at", 1).to_list(200)
    latest = [{"$match": q}, {"$sort": {"created_at": -1}}, {"$group": {"_id": "$question_id", "text": {"$first": "$text"}}}]
    entries = {r["_id"]: r["text"] for r in await db.learner_entries.aggregate(latest).to_list(200)}
    feedbacks = await db.ai_feedbacks.find(q, {"_id": 0}).sort("created_at", -1).to_list(200)
    reflections = await db.reflections.find(q, {"_id": 0}).sort("created_at", -1).to_list(200)
    ratings = {r["reflection_id"]: r["rating"] for r in await db.course_ratings.find(q, {"_id": 0}).to_list(200)}
    for r in reflections:
        r["rating"] = ratings.get(r["id"])
    return {
        "course": course, "persona": persona, "materials": materials, "entries": entries,
        "feedbacks": feedbacks, "reflections": reflections,
        "recommended": bool(profile and profile.get("persona_id") == course["persona_id"]),
        "progress": reflections[0]["level"] if reflections else 0,
    }


@router.post("/courses/{cid}/entries")
async def save_entry(cid: str, body: EntryIn, user: dict = Depends(student_only)):
    _question(await _course(cid), body.question_id)
    return await _save_entry(user["id"], cid, body, "manual")


@router.post("/courses/{cid}/ai-feedback")
async def ai_feedback(cid: str, body: EntryIn, user: dict = Depends(student_only)):
    course = await _course(cid)
    question = _question(course, body.question_id)
    used = await db.ai_feedbacks.count_documents({"user_id": user["id"], "created_at": {"$gte": now() - timedelta(days=1)}})
    if used >= AI_DAILY_LIMIT:
        raise HTTPException(429, f"AIフィードバックは1日{AI_DAILY_LIMIT}回までです。時間をおいてお試しください")
    entry = await _save_entry(user["id"], cid, body, "ai_feedback")
    persona = await db.personas.find_one({"id": course["persona_id"]}, {"_id": 0})
    system = await system_prompt_for(course)
    message = build_user_message(course, persona, question, body.text)

    async def events():
        chunks = []
        try:
            async for delta in stream_feedback(system, message, f"fb_{entry['id']}"):
                chunks.append(delta)
                yield f"data: {json.dumps({'delta': delta}, ensure_ascii=False)}\n\n"
            ts = now()
            doc = {"id": new_id("aifb"), "user_id": user["id"], "course_id": cid, "question_id": question["id"],
                   "entry_id": entry["id"], "input": body.text, "response": "".join(chunks),
                   "model": f"{os.environ['LLM_PROVIDER']}/{os.environ['LLM_MODEL']}", "created_at": ts, "updated_at": ts}
            await db.ai_feedbacks.insert_one(dict(doc))
            yield f"data: {json.dumps({'done': True, 'feedback': doc}, ensure_ascii=False, default=str)}\n\n"
        except Exception:
            logging.getLogger(__name__).exception("AI feedback failed")
            yield f"data: {json.dumps({'error': 'AIフィードバックの生成に失敗しました。時間をおいて再度お試しください'}, ensure_ascii=False)}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.post("/courses/{cid}/reflections")
async def create_reflection(cid: str, body: ReflectionIn, user: dict = Depends(student_only)):
    await _course(cid)
    ts = now()
    doc = {"id": new_id("refl"), "user_id": user["id"], "course_id": cid, "summary": body.summary,
           "level": body.level, "level_label": LEVELS[body.level], "created_at": ts, "updated_at": ts}
    await db.reflections.insert_one(dict(doc))
    await db.course_ratings.insert_one({"id": new_id("rate"), "user_id": user["id"], "course_id": cid,
                                        "reflection_id": doc["id"], "rating": body.rating, "created_at": ts, "updated_at": ts})
    return {**doc, "rating": body.rating}
