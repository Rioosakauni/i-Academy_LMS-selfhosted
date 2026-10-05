from fastapi import APIRouter, Depends

from core import db, get_current_user

router = APIRouter(tags=["masters"])


@router.get("/masters/phases")
async def phases(_: dict = Depends(get_current_user)):
    return await db.phases.find({}, {"_id": 0}).sort("order", 1).to_list(50)


@router.get("/masters/personas")
async def personas(_: dict = Depends(get_current_user)):
    return await db.personas.find({"active": True}, {"_id": 0}).sort("order", 1).to_list(200)


@router.get("/masters/rubric-levels")
async def rubric_levels(_: dict = Depends(get_current_user)):
    return await db.rubric_levels.find({}, {"_id": 0}).sort("order", 1).to_list(20)


@router.get("/masters/competencies")
async def competencies(_: dict = Depends(get_current_user)):
    return await db.competencies.find({"active": True}, {"_id": 0}).sort("order", 1).to_list(50)


@router.get("/masters/consent")
async def consent(_: dict = Depends(get_current_user)):
    return await db.consent_documents.find_one({"is_current": True}, {"_id": 0})


@router.get("/courses")
async def courses(_: dict = Depends(get_current_user)):
    fields = {"_id": 0, "id": 1, "number": 1, "order": 1, "phase": 1, "title": 1, "persona_id": 1, "keywords": 1}
    return await db.courses.find({"active": True}, fields).sort("order", 1).to_list(200)
