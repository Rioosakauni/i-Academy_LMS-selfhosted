from fastapi import APIRouter, Depends

from core import db, NO_ID, require_roles

router = APIRouter(prefix="/teacher", tags=["teacher"])
teacher_only = require_roles("teacher", "admin")


@router.get("/students")
async def list_students(_: dict = Depends(teacher_only)):
    query = {"roles": "student", "$nor": [{"roles": "teacher"}, {"roles": "admin"}]}
    users = await db.users.find(query, {"_id": 0, "password_hash": 0}).sort("created_at", 1).to_list(5000)
    profiles = {p["user_id"]: p for p in await db.student_profiles.find({}, NO_ID).to_list(5000)}
    personas = {p["id"]: p["text"] for p in await db.personas.find({}, NO_ID).to_list(200)}
    n_courses = await db.courses.count_documents({"active": True})
    latest = [{"$sort": {"created_at": -1}},
              {"$group": {"_id": {"u": "$user_id", "c": "$course_id"}, "level": {"$first": "$level"}, "n": {"$sum": 1}}},
              {"$group": {"_id": "$_id.u", "total": {"$sum": "$level"}, "courses": {"$sum": 1}, "n": {"$sum": "$n"}}}]
    refl = {r["_id"]: r for r in await db.reflections.aggregate(latest).to_list(5000)}

    async def counts(col, match=None):
        pipe = ([{"$match": match}] if match else []) + [{"$group": {"_id": "$user_id", "n": {"$sum": 1}}}]
        return {r["_id"]: r["n"] for r in await db[col].aggregate(pipe).to_list(5000)}

    sa, cons = await counts("self_assessments"), await counts("consultations", {"status": {"$ne": "done"}})
    result = []
    for u in users:
        p = profiles.get(u["id"])
        r = refl.get(u["id"], {})
        result.append({
            "user_id": u["id"], "email": u["email"], "profile": p,
            "persona_text": personas.get(p["persona_id"]) if p else None,
            "progress": round(r.get("total", 0) / n_courses) if n_courses else 0,
            "courses_started": r.get("courses", 0), "reflection_count": r.get("n", 0),
            "assessment_count": sa.get(u["id"], 0), "open_consultations": cons.get(u["id"], 0),
        })
    return result
