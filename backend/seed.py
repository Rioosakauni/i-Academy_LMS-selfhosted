import os
from core import db, now
from seed_data import (PHASES, PERSONAS, COURSES, RUBRIC_LEVELS, COMPETENCIES, CONSENT_DOCUMENT,
                       FRIENDLY_TITLES, DEFAULT_AI_PROMPT, DEFAULT_TAGS)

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
    await db.resources.create_index("id", unique=True)
    await db.resources.create_index([("status", 1), ("deadline", 1)])
    await db.tags.create_index("id", unique=True)
    await db.startups.create_index("id", unique=True)
    await db.startups.create_index("user_id", unique=True)
    await db.startup_needs.create_index("startup_id")
    await db.internships.create_index("id", unique=True)
    await db.internships.create_index([("match_id", 1), ("created_at", -1)])
    await db.internships.create_index("member_user_id")
    for col in ("internship_status_history", "internship_feedbacks"):
        await db[col].create_index("internship_id")
    await db.member_public_profiles.create_index("anon_id", unique=True)
    await db.member_public_profiles.create_index("user_id", unique=True)
    for col in ("member_interests", "visibility_settings"):
        await db[col].create_index("user_id", unique=True)
    await db.profile_view_logs.create_index([("anon_id", 1), ("viewed_at", -1)])
    await db.match_requests.create_index([("member_user_id", 1), ("startup_id", 1)])
    await db.matches.create_index([("member_user_id", 1), ("startup_id", 1)])
    await db.messages.create_index([("match_id", 1), ("created_at", 1)])
    await db.member_ratings.create_index([("member_user_id", 1), ("target_type", 1), ("ref_id", 1)], unique=True)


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


ROLE_MAP = {"student": "member", "teacher": "mentor"}
TERMS = [("学生", "メンバー"), ("教員", "メンター")]


def _replace_terms(field: str):
    expr = f"${field}"
    for old, new in TERMS:
        expr = {"$replaceAll": {"input": expr, "find": old, "replacement": new}}
    return expr


async def _rename_roles():
    for col in ("users", "staff_allowlist"):
        async for d in db[col].find({"roles": {"$in": list(ROLE_MAP)}}, {"_id": 1, "roles": 1}):
            roles = list(dict.fromkeys(ROLE_MAP.get(r, r) for r in d["roles"]))
            await db[col].update_one({"_id": d["_id"]}, {"$set": {"roles": roles, "updated_at": now()}})
    for col in ("forum_posts", "forum_comments"):
        for old, new in ROLE_MAP.items():
            await db[col].update_many({"author_role": old}, {"$set": {"author_role": new}})
    await db.consent_documents.update_many({}, [{"$set": {"text": _replace_terms("text")}}])
    await db.ai_prompts.update_many({}, [{"$set": {"system_prompt": _replace_terms("system_prompt")}}])
    await db.users.update_many({"is_test": True}, [{"$set": {"name": _replace_terms("name")}}])


async def _events_to_resources():
    async for e in db.events_links.find({}, {"_id": 0}):
        await db.resources.update_one({"id": e["id"]}, {"$setOnInsert": {
            "id": e["id"], "kind": e["kind"], "title": e["title"], "url": e["url"], "organizer": "",
            "summary": e.get("description", ""), "target": "", "deadline": None, "status": "published",
            "created_by": e.get("created_by"), "created_at": e["created_at"], "updated_at": now()}}, upsert=True)


def keyword_instruction(keywords: list) -> str:
    """学習キーワードを、講座ごとの AI 追加指示の一文にする。キーワード廃止の準備。"""
    words = [k.strip() for k in keywords or [] if k and k.strip()]
    if not words:
        return ""
    return "この講座では" + "".join(f"「{w}」" for w in words) + "の観点を重視してフィードバックしてください。"


async def _keywords_to_ai_prompt():
    async for c in db.courses.find({"keywords": {"$exists": True, "$ne": []}}, {"_id": 0, "id": 1, "keywords": 1, "ai_prompt": 1}):
        line = keyword_instruction(c.get("keywords"))
        current = (c.get("ai_prompt") or "").rstrip()
        if not line or line in current:
            continue
        new_prompt = f"{current}\n\n{line}" if current else line
        await db.courses.update_one({"id": c["id"]}, {"$set": {"ai_prompt": new_prompt, "updated_at": now()}})


MIGRATIONS = [("2026-10-05-friendly-titles", _friendly_titles), ("2026-10-05-friendly-titles-v2", _friendly_titles),
              ("2026-10-05-rubric-v2", _rubric_v2), ("2026-10-05-workshop-option", _workshop_option),
              ("2026-10-05-role-rename-member-mentor", _rename_roles), ("2026-10-05-events-to-resources", _events_to_resources),
              ("2026-12-04-keywords-to-ai-prompt", _keywords_to_ai_prompt)]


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
    await _insert_missing("tags", "id", [
        {"id": f"tag-{i + 1:02d}", "name": name, "order": i + 1, "active": True} for i, name in enumerate(DEFAULT_TAGS)
    ])
    admins = [e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()]
    await _insert_missing("staff_allowlist", "email", [
        {"email": e, "roles": ["mentor", "admin"], "note": "初期管理者", "is_test": False} for e in admins
    ])
