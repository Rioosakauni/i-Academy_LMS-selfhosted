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
# Collections holding per-user data (used for test-data purge / backups)
USER_DATA_COLLECTIONS = [
    "student_profiles", "student_profile_history", "consent_records", "user_sessions",
    "ai_feedbacks", "learner_entries", "reflections", "course_ratings", "forum_posts",
    "forum_comments", "consultations", "self_assessments", "teacher_assessments", "deliverables",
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
    # Teacher/admin roles always come from the allowlist (server-side source of truth)
    roles = (["student"] if "student" in user.get("roles", []) else []) + await staff_roles(user["email"])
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
