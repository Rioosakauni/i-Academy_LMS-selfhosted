import os
from core import db, now
from seed_data import (PHASES, PERSONAS, COURSES, RUBRIC_LEVELS, COMPETENCIES, CONSENT_DOCUMENT,
                       FRIENDLY_TITLES, DEFAULT_AI_PROMPT)

RUBRIC_V2_IDS = ("comp-6", "comp-7")


async def _insert_missing(collection: str, key: str, docs: list):
    for doc in docs:
        ts = now()
        await db[collection].update_one(
            {key: doc[key]},
            {"$setOnInsert": {**doc, "created_at": ts, "updated_at": ts}},
            upsert=True,
        )


async def create_indexes():
    await db.users.create_index("id", unique=True)
    await db.users.create_index("email", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.login_attempts.create_index("identifier")
    await db.staff_allowlist.create_index("email", unique=True)
    await db.student_profiles.create_index("user_id", unique=True)
    await db.personas.create_index("id", unique=True)
    await db.courses.create_index("id", unique=True)
    await db.competencies.create_index("id", unique=True)
    await db.rubric_levels.create_index("id", unique=True)
    for col in ("reflections", "course_ratings", "learner_entries", "ai_feedbacks"):
        await db[col].create_index([("user_id", 1), ("course_id", 1), ("created_at", -1)])
    await db.course_materials.create_index("course_id")
    await db.forum_posts.create_index([("created_at", -1)])
    await db.forum_comments.create_index("post_id")
    for col in ("consultations", "self_assessments", "deliverables"):
        await db[col].create_index([("user_id", 1), ("created_at", -1)])


async def _friendly_titles():
    for i, (pid, _) in enumerate(PERSONAS):
        text, title = FRIENDLY_TITLES[i]
        await db.personas.update_one({"id": pid}, [{"$set": {
            "description": {"$ifNull": ["$description", "$text"]}, "text": text, "updated_at": now()}}])
        await db.courses.update_one({"id": f"course-{i + 1:02d}"}, [{"$set": {
            "academic_title": {"$ifNull": ["$academic_title", "$title"]}, "title": title, "updated_at": now()}}])


async def _rubric_v2():
    for i, (name, descs) in enumerate(COMPETENCIES):
        if f"comp-{i + 1}" in RUBRIC_V2_IDS:
            await db.competencies.update_one({"id": f"comp-{i + 1}"}, {"$set": {
                "name": name, "descriptors": [{"level_id": f"L{j + 1}", "text": t} for j, t in enumerate(descs)],
                "updated_at": now()}})


async def _workshop_option():
    for i in range(16):
        await db.courses.update_one({"id": f"course-{i + 1:02d}"}, {"$set": {"has_workshop": i < 8, "updated_at": now()}})


MIGRATIONS = [("2026-10-05-friendly-titles", _friendly_titles), ("2026-10-05-friendly-titles-v2", _friendly_titles),
              ("2026-10-05-rubric-v2", _rubric_v2), ("2026-10-05-workshop-option", _workshop_option)]


async def apply_migrations():
    """One-time data migrations for already-seeded DBs (recorded in `migrations`)."""
    for mid, fn in MIGRATIONS:
        if await db.migrations.find_one({"id": mid}):
            continue
        await fn()
        await db.migrations.insert_one({"id": mid, "applied_at": now(), "created_at": now(), "updated_at": now()})


async def seed_masters():
    """Insert seed masters only when missing, so admin edits in DB are never overwritten."""
    await _insert_missing("phases", "id", PHASES)
    await _insert_missing("personas", "id", [
        {"id": pid, "text": FRIENDLY_TITLES[i][0], "description": text, "order": i + 1,
         "phase": "pre" if i < 8 else "main", "active": True}
        for i, (pid, text) in enumerate(PERSONAS)
    ])
    await _insert_missing("courses", "id", [
        {
            "id": f"course-{i + 1:02d}", "number": i + 1, "order": i + 1,
            "phase": "pre" if i < 8 else "main", "title": FRIENDLY_TITLES[i][1], "academic_title": title,
            "questions": [{"id": f"q-{i + 1:02d}-1", "text": question, "order": 1}],
            "keywords": keywords, "persona_id": persona_id, "context": "",
            "video_urls": [], "workshop_url": "", "consult_form_url": "", "has_workshop": i < 8,
            "competency_ids": [], "ai_prompt": "", "active": True,
        }
        for i, (title, question, keywords, persona_id) in enumerate(COURSES)
    ])
    await _insert_missing("rubric_levels", "id", [
        {"id": f"L{i + 1}", "order": i + 1, "name": name} for i, name in enumerate(RUBRIC_LEVELS)
    ])
    await _insert_missing("competencies", "id", [
        {
            "id": f"comp-{i + 1}", "order": i + 1, "name": name, "active": True,
            "descriptors": [{"level_id": f"L{j + 1}", "text": t} for j, t in enumerate(descs)],
        }
        for i, (name, descs) in enumerate(COMPETENCIES)
    ])
    await _insert_missing("consent_documents", "version", [{**CONSENT_DOCUMENT, "is_current": True}])
    await _insert_missing("ai_prompts", "id", [{"id": "default", "system_prompt": DEFAULT_AI_PROMPT}])
    admins = [e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()]
    await _insert_missing("staff_allowlist", "email", [
        {"email": e, "roles": ["teacher", "admin"], "note": "初期管理者", "is_test": False} for e in admins
    ])
