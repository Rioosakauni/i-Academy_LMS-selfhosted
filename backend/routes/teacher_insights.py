import csv
import io
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Response

from core import db, require_roles

router = APIRouter(prefix="/teacher", tags=["teacher-insights"])
teacher_only = require_roles("teacher", "admin")
JST = timezone(timedelta(hours=9))


async def student_names() -> dict:
    return {p["user_id"]: p["name"] for p in await db.student_profiles.find({}, {"_id": 0, "user_id": 1, "name": 1}).to_list(10000)}


async def course_titles() -> dict:
    return {c["id"]: c["title"] for c in await db.courses.find({}, {"_id": 0, "id": 1, "title": 1}).to_list(500)}


def _day(v: str, end: bool) -> datetime:
    try:
        d = datetime.strptime(v, "%Y-%m-%d").replace(tzinfo=JST)
    except ValueError:
        raise HTTPException(422, "日付は YYYY-MM-DD 形式で指定してください")
    return d + timedelta(days=1) if end else d


async def _reflections(course_id, user_id, date_from, date_to):
    q = {}
    if course_id:
        q["course_id"] = course_id
    if user_id:
        q["user_id"] = user_id
    if date_from or date_to:
        q["created_at"] = {}
        if date_from:
            q["created_at"]["$gte"] = _day(date_from, False)
        if date_to:
            q["created_at"]["$lt"] = _day(date_to, True)
    rows = await db.reflections.find(q, {"_id": 0}).sort("created_at", -1).to_list(20000)
    names, titles = await student_names(), await course_titles()
    ratings = {r["reflection_id"]: r["rating"] for r in await db.course_ratings.find(
        {"reflection_id": {"$in": [r["id"] for r in rows]}}, {"_id": 0, "reflection_id": 1, "rating": 1}).to_list(20000)}
    for r in rows:
        r.update({"student_name": names.get(r["user_id"], "（未設定）"), "course_title": titles.get(r["course_id"], ""),
                  "rating": ratings.get(r["id"])})
    return rows


@router.get("/reflections")
async def list_reflections(course_id: str | None = None, user_id: str | None = None, date_from: str | None = None,
                           date_to: str | None = None, _: dict = Depends(teacher_only)):
    return await _reflections(course_id, user_id, date_from, date_to)


async def _thoughts(rows: list) -> dict:
    """各振り返り時点での「あなたの考え」（問いごとの最新）を返す。"""
    if not rows:
        return {}
    entries = await db.learner_entries.find(
        {"user_id": {"$in": list({r["user_id"] for r in rows})}, "course_id": {"$in": list({r["course_id"] for r in rows})}},
        {"_id": 0}).sort("created_at", 1).to_list(50000)
    questions = {q["id"]: q["text"] for c in await db.courses.find({}, {"_id": 0, "questions": 1}).to_list(500)
                 for q in c.get("questions", [])}
    result = {}
    for r in rows:
        latest = {}
        for e in entries:
            if e["user_id"] == r["user_id"] and e["course_id"] == r["course_id"] and e["created_at"] <= r["created_at"]:
                latest[e["question_id"]] = e["text"]
        result[r["id"]] = "\n\n".join(f"【問い】{questions.get(q, '')}\n{t}" for q, t in latest.items())
    return result


@router.get("/reflections.csv")
async def reflections_csv(course_id: str | None = None, user_id: str | None = None, date_from: str | None = None,
                          date_to: str | None = None, _: dict = Depends(teacher_only)):
    rows = await _reflections(course_id, user_id, date_from, date_to)
    thoughts = await _thoughts(rows)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["日時", "学生名", "学生ID", "講座", "学習進捗", "おすすめ度", "理解したことのまとめ", "あなたの考え"])
    for r in rows:
        w.writerow([r["created_at"].astimezone(JST).strftime("%Y-%m-%d %H:%M"), r["student_name"], r["user_id"],
                    r["course_title"], r["level_label"], r["rating"] or "", r["summary"], thoughts.get(r["id"], "")])
    return Response("\ufeff" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="reflections.csv"'})


@router.get("/ratings")
async def ratings(_: dict = Depends(teacher_only)):
    names = await student_names()
    rows = await db.course_ratings.find({}, {"_id": 0}).sort("created_at", -1).to_list(20000)
    courses = await db.courses.find({"active": True}, {"_id": 0, "id": 1, "title": 1, "order": 1}).sort("order", 1).to_list(500)
    result = []
    for c in courses:
        items = [{"student_name": names.get(r["user_id"], "（未設定）"), "user_id": r["user_id"], "rating": r["rating"],
                  "created_at": r["created_at"]} for r in rows if r["course_id"] == c["id"]]
        avg = round(sum(i["rating"] for i in items) / len(items), 2) if items else None
        result.append({"course_id": c["id"], "title": c["title"], "avg": avg, "count": len(items), "items": items})
    return result


@router.get("/students/{uid}")
async def student_detail(uid: str, _: dict = Depends(teacher_only)):
    user = await db.users.find_one({"id": uid, "roles": "student"}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(404, "学生が見つかりません")
    q = {"user_id": uid}
    profile = await db.student_profiles.find_one(q, {"_id": 0})
    persona = await db.personas.find_one({"id": profile["persona_id"]}, {"_id": 0}) if profile else None
    titles = await course_titles()
    consultations = await db.consultations.find(q, {"_id": 0}).sort("created_at", -1).to_list(1000)
    for c in consultations:
        c["course_title"] = titles.get(c.get("course_id"))
    return {
        "user": {"id": user["id"], "email": user["email"]}, "profile": profile, "persona": persona,
        "reflections": await _reflections(None, uid, None, None),
        "self_assessments": await db.self_assessments.find(q, {"_id": 0}).sort("created_at", 1).to_list(1000),
        "deliverables": await db.deliverables.find(q, {"_id": 0}).sort("created_at", -1).to_list(1000),
        "consultations": consultations,
        "teacher_assessments": await db.teacher_assessments.find({"student_id": uid}, {"_id": 0}).sort("created_at", -1).to_list(1000),
    }
