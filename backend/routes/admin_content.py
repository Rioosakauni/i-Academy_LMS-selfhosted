import uuid
from typing import List
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field, field_validator

from core import db, now, new_id, get_current_user, require_roles
from storage import APP_NAME, get_object, put_object

router = APIRouter(tags=["admin-content"])
admin_only = require_roles("admin")
MAX_FILE = 20 * 1024 * 1024


def _url(v: str) -> str:
    v = (v or "").strip()
    if v and not v.startswith(("http://", "https://")):
        raise ValueError("URLは http:// または https:// で始めてください")
    return v


class QuestionIn(BaseModel):
    id: str | None = None
    text: str = Field(min_length=1, max_length=1000)


class CourseIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    academic_title: str = Field(default="", max_length=200)
    phase: str = Field(default="pre", max_length=20)
    persona_id: str = Field(min_length=1, max_length=20)
    context: str = Field(default="", max_length=8000)
    keywords: List[str] = Field(default_factory=list)
    questions: List[QuestionIn] = Field(default_factory=list)
    video_urls: List[str] = Field(default_factory=list)
    workshop_url: str = Field(default="", max_length=1000)
    consult_form_url: str = Field(default="", max_length=1000)
    has_workshop: bool = False
    competency_ids: List[str] = Field(default_factory=list)
    ai_prompt: str = Field(default="", max_length=8000)
    active: bool = True

    @field_validator("workshop_url", "consult_form_url")
    @classmethod
    def v_url(cls, v):
        return _url(v)

    @field_validator("video_urls")
    @classmethod
    def v_urls(cls, v):
        return [_url(u) for u in v if u.strip()]

    @field_validator("keywords")
    @classmethod
    def v_kw(cls, v):
        return [k.strip().lstrip("#") for k in v if k.strip()]


class MaterialIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    url: str = Field(min_length=1, max_length=1000)

    @field_validator("url")
    @classmethod
    def v_url(cls, v):
        return _url(v)


class PersonaIn(BaseModel):
    text: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=1000)
    phase: str = Field(default="pre", max_length=20)
    active: bool = True


class CompetencyIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    descriptors: List[str] = Field(min_length=6, max_length=6)
    active: bool = True


class LevelIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)


class PromptIn(BaseModel):
    system_prompt: str = Field(min_length=1, max_length=8000)


async def _course_doc(body: CourseIn) -> dict:
    if not await db.personas.find_one({"id": body.persona_id}):
        raise HTTPException(422, "現在地（ペルソナ）が見つかりません")
    valid = {c["id"] for c in await db.competencies.find({}, {"_id": 0, "id": 1}).to_list(100)}
    if any(c not in valid for c in body.competency_ids):
        raise HTTPException(422, "コンピテンシーの指定が不正です")
    data = body.model_dump()
    data["questions"] = [{"id": q.id or f"q-{uuid.uuid4().hex[:8]}", "text": q.text.strip(), "order": i + 1}
                         for i, q in enumerate(body.questions)]
    return data


@router.get("/admin/courses")
async def admin_courses(_: dict = Depends(admin_only)):
    return await db.courses.find({}, {"_id": 0}).sort("order", 1).to_list(500)


@router.post("/admin/courses")
async def create_course(body: CourseIn, user: dict = Depends(admin_only)):
    data = await _course_doc(body)
    last = await db.courses.find_one({}, {"_id": 0, "order": 1, "number": 1}, sort=[("order", -1)])
    n = (last["order"] if last else 0) + 1
    ts = now()
    doc = {"id": new_id("course"), "number": n, "order": n, **data, "created_at": ts, "updated_at": ts}
    await db.courses.insert_one(dict(doc))
    return doc


@router.put("/admin/courses/{cid}")
async def update_course(cid: str, body: CourseIn, _: dict = Depends(admin_only)):
    data = await _course_doc(body)
    res = await db.courses.update_one({"id": cid}, {"$set": {**data, "updated_at": now()}})
    if not res.matched_count:
        raise HTTPException(404, "講座が見つかりません")
    return await db.courses.find_one({"id": cid}, {"_id": 0})


@router.post("/admin/courses/{cid}/materials")
async def add_material(cid: str, body: MaterialIn, user: dict = Depends(admin_only)):
    if not await db.courses.find_one({"id": cid}):
        raise HTTPException(404, "講座が見つかりません")
    ts = now()
    doc = {"id": new_id("mat"), "course_id": cid, "kind": "link", "title": body.title.strip(), "url": body.url,
           "is_deleted": False, "created_by": user["id"], "created_at": ts, "updated_at": ts}
    await db.course_materials.insert_one(dict(doc))
    return doc


@router.post("/admin/courses/{cid}/materials/upload")
async def upload_material(cid: str, title: str = Form(...), file: UploadFile = File(...), user: dict = Depends(admin_only)):
    if not await db.courses.find_one({"id": cid}):
        raise HTTPException(404, "講座が見つかりません")
    data = await file.read()
    if not data or len(data) > MAX_FILE:
        raise HTTPException(422, "ファイルは20MB以下にしてください")
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else "bin"
    mid = new_id("mat")
    stored = await put_object(f"{APP_NAME}/materials/{cid}/{mid}.{ext}", data, file.content_type or "application/octet-stream")
    ts = now()
    doc = {"id": mid, "course_id": cid, "kind": "file", "title": (title.strip() or file.filename)[:200],
           "url": f"/api/materials/{mid}/file", "storage_path": stored["path"], "original_filename": file.filename,
           "content_type": file.content_type, "size": len(data), "is_deleted": False, "created_by": user["id"],
           "created_at": ts, "updated_at": ts}
    await db.course_materials.insert_one(dict(doc))
    doc.pop("storage_path")
    return doc


@router.get("/admin/courses/{cid}/materials")
async def list_materials(cid: str, _: dict = Depends(admin_only)):
    return await db.course_materials.find({"course_id": cid, "is_deleted": {"$ne": True}}, {"_id": 0, "storage_path": 0}).to_list(500)


@router.delete("/admin/materials/{mid}")
async def delete_material(mid: str, _: dict = Depends(admin_only)):
    res = await db.course_materials.update_one({"id": mid}, {"$set": {"is_deleted": True, "updated_at": now()}})
    if not res.matched_count:
        raise HTTPException(404, "資料が見つかりません")
    return {"ok": True}


@router.get("/materials/{mid}/file")
async def download_material(mid: str, _: dict = Depends(get_current_user)):
    m = await db.course_materials.find_one({"id": mid, "kind": "file", "is_deleted": {"$ne": True}}, {"_id": 0})
    if not m:
        raise HTTPException(404, "資料が見つかりません")
    data, ctype = await get_object(m["storage_path"])
    return Response(data, media_type=m.get("content_type") or ctype,
                    headers={"Content-Disposition": f"inline; filename*=UTF-8''{quote(m['original_filename'] or 'file')}"})


@router.get("/admin/personas")
async def admin_personas(_: dict = Depends(admin_only)):
    return await db.personas.find({}, {"_id": 0}).sort("order", 1).to_list(500)


@router.post("/admin/personas")
async def create_persona(body: PersonaIn, _: dict = Depends(admin_only)):
    last = await db.personas.find_one({}, {"_id": 0, "order": 1}, sort=[("order", -1)])
    n = (last["order"] if last else 0) + 1
    ts = now()
    doc = {"id": f"P{n:02d}" if not await db.personas.find_one({"id": f"P{n:02d}"}) else new_id("P"),
           "order": n, **body.model_dump(), "created_at": ts, "updated_at": ts}
    await db.personas.insert_one(dict(doc))
    return doc


@router.put("/admin/personas/{pid}")
async def update_persona(pid: str, body: PersonaIn, _: dict = Depends(admin_only)):
    res = await db.personas.update_one({"id": pid}, {"$set": {**body.model_dump(), "updated_at": now()}})
    if not res.matched_count:
        raise HTTPException(404, "現在地が見つかりません")
    return await db.personas.find_one({"id": pid}, {"_id": 0})


@router.get("/admin/competencies")
async def admin_competencies(_: dict = Depends(admin_only)):
    return await db.competencies.find({}, {"_id": 0}).sort("order", 1).to_list(100)


@router.post("/admin/competencies")
async def create_competency(body: CompetencyIn, _: dict = Depends(admin_only)):
    last = await db.competencies.find_one({}, {"_id": 0, "order": 1}, sort=[("order", -1)])
    n = (last["order"] if last else 0) + 1
    ts = now()
    doc = {"id": new_id("comp"), "order": n, "name": body.name, "active": body.active,
           "descriptors": [{"level_id": f"L{i + 1}", "text": t.strip()} for i, t in enumerate(body.descriptors)],
           "created_at": ts, "updated_at": ts}
    await db.competencies.insert_one(dict(doc))
    return doc


@router.put("/admin/competencies/{cid}")
async def update_competency(cid: str, body: CompetencyIn, _: dict = Depends(admin_only)):
    if any(not t.strip() for t in body.descriptors):
        raise HTTPException(422, "6段階すべての記述文を入力してください")
    res = await db.competencies.update_one({"id": cid}, {"$set": {
        "name": body.name.strip(), "active": body.active, "updated_at": now(),
        "descriptors": [{"level_id": f"L{i + 1}", "text": t.strip()} for i, t in enumerate(body.descriptors)]}})
    if not res.matched_count:
        raise HTTPException(404, "コンピテンシーが見つかりません")
    return await db.competencies.find_one({"id": cid}, {"_id": 0})


@router.put("/admin/rubric-levels/{lid}")
async def update_level(lid: str, body: LevelIn, _: dict = Depends(admin_only)):
    res = await db.rubric_levels.update_one({"id": lid}, {"$set": {"name": body.name.strip(), "updated_at": now()}})
    if not res.matched_count:
        raise HTTPException(404, "段階が見つかりません")
    return await db.rubric_levels.find_one({"id": lid}, {"_id": 0})


@router.get("/admin/ai-prompt")
async def get_prompt(_: dict = Depends(admin_only)):
    return await db.ai_prompts.find_one({"id": "default"}, {"_id": 0})


@router.put("/admin/ai-prompt")
async def update_prompt(body: PromptIn, user: dict = Depends(admin_only)):
    ts = now()
    old = await db.ai_prompts.find_one({"id": "default"}, {"_id": 0})
    if old:
        await db.ai_prompt_history.insert_one({**old, "archived_at": ts, "created_at": ts, "updated_at": ts})
    await db.ai_prompts.update_one({"id": "default"}, {"$set": {"system_prompt": body.system_prompt, "updated_at": ts,
                                                                "updated_by": user["id"]}}, upsert=True)
    return await db.ai_prompts.find_one({"id": "default"}, {"_id": 0})
