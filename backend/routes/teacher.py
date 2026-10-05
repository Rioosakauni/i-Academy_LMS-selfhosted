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
    result = []
    for u in users:
        p = profiles.get(u["id"])
        result.append({
            "user_id": u["id"], "email": u["email"], "profile": p,
            "persona_text": personas.get(p["persona_id"]) if p else None,
        })
    return result
