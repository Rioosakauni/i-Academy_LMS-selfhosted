import os
import uuid
import secrets
from datetime import datetime, timezone, timedelta

import bcrypt
from fastapi import Request, HTTPException, Depends, Response
from motor.motor_asyncio import AsyncIOMotorClient

client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)
db = client[os.environ["DB_NAME"]]

SESSION_DAYS = 7
NO_ID = {"_id": 0}
# Roles: member (メンバー), mentor (メンター), startup (スタートアップ), admin (管理者)
ROLES = ("member", "mentor", "startup", "admin")
SELF_ROLES = ("member", "startup")
STAFF_ROLES = ("mentor", "admin")
# Collections holding per-user data (used for test-data purge / backups)
USER_DATA_COLLECTIONS = [
    "student_profiles", "student_profile_history", "consent_records", "user_sessions",
    "ai_feedbacks", "learner_entries", "reflections", "course_ratings", "forum_posts",
    "forum_comments", "consultations", "self_assessments", "teacher_assessments", "deliverables",
    "member_interests", "member_public_profiles", "visibility_settings", "match_requests", "matches",
    "reports", "member_ratings",
]


def now():
    return datetime.now(timezone.utc)


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def set_session_cookie(response: Response, token: str):
    response.set_cookie("session_token", token, httponly=True, secure=True, samesite="none",
                        max_age=SESSION_DAYS * 86400, path="/")


async def create_session(user_id: str, response: Response, token: str | None = None):
    token = token or secrets.token_urlsafe(32)
    await db.user_sessions.insert_one({
        "session_token": token, "user_id": user_id, "created_at": now(),
        "expires_at": now() + timedelta(days=SESSION_DAYS),
    })
    set_session_cookie(response, token)


async def staff_roles(email: str) -> list:
    doc = await db.staff_allowlist.find_one({"email": email.lower()}, NO_ID)
    return doc["roles"] if doc else []


async def merged_roles(user: dict) -> list:
    return [r for r in SELF_ROLES if r in user.get("roles", [])] + await staff_roles(user["email"])


def _token_from(request: Request):
    token = request.cookies.get("session_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    return token


async def get_current_user(request: Request) -> dict:
    token = _token_from(request)
    if not token:
        raise HTTPException(401, "ログインが必要です")
    session = await db.user_sessions.find_one({"session_token": token}, NO_ID)
    if not session:
        raise HTTPException(401, "セッションが無効です。再度ログインしてください")
    expires = session["expires_at"]
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires < now():
        raise HTTPException(401, "セッションの有効期限が切れました")
    user = await db.users.find_one({"id": session["user_id"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(401, "ユーザーが見つかりません")
    # Mentor/admin roles always come from the allowlist (server-side source of truth)
    roles = await merged_roles(user)
    if roles != user.get("roles"):
        await db.users.update_one({"id": user["id"]}, {"$set": {"roles": roles, "updated_at": now()}})
        user["roles"] = roles
    return user


def require_roles(*roles):
    async def dep(user: dict = Depends(get_current_user)):
        if not set(roles) & set(user["roles"]):
            raise HTTPException(403, "この操作を行う権限がありません")
        return user
    return dep


async def purge_users(ids: list) -> dict:
    """Delete users and every record they own (test-data cleanup)."""
    owner = {"$or": [{"user_id": {"$in": ids}}, {"author_id": {"$in": ids}}, {"student_id": {"$in": ids}},
                     {"teacher_id": {"$in": ids}}, {"member_user_id": {"$in": ids}}]}
    from eco import delete_startup_cascade, delete_internships
    await delete_internships({"member_user_id": {"$in": ids}})
    await delete_startup_cascade([s["id"] for s in await db.startups.find({"user_id": {"$in": ids}}, {"_id": 0, "id": 1}).to_list(10000)])
    anon = [p["anon_id"] for p in await db.member_public_profiles.find({"user_id": {"$in": ids}}, {"_id": 0, "anon_id": 1}).to_list(100000)]
    await db.profile_view_logs.delete_many({"anon_id": {"$in": anon}})
    mids = [m["id"] for m in await db.matches.find({"member_user_id": {"$in": ids}}, {"_id": 0, "id": 1}).to_list(100000)]
    await db.messages.delete_many({"match_id": {"$in": mids}})
    posts = [p["id"] for p in await db.forum_posts.find({"author_id": {"$in": ids}}, {"_id": 0, "id": 1}).to_list(100000)]
    counts = {"forum_comments_on_posts": (await db.forum_comments.delete_many({"post_id": {"$in": posts}})).deleted_count}
    for col in USER_DATA_COLLECTIONS:
        counts[col] = (await db[col].delete_many(owner)).deleted_count
    emails = [u["email"] for u in await db.users.find({"id": {"$in": ids}}, {"_id": 0, "email": 1}).to_list(100000)]
    counts["users"] = (await db.users.delete_many({"id": {"$in": ids}})).deleted_count
    counts["staff_allowlist"] = (await db.staff_allowlist.delete_many({"email": {"$in": emails}, "is_test": True})).deleted_count
    return counts
