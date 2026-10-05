from datetime import timedelta

import httpx
from fastapi import APIRouter, Request, Response, HTTPException, Depends
from pydantic import BaseModel, Field

from core import (db, now, new_id, NO_ID, verify_password, create_session, staff_roles,
                  get_current_user, _token_from)

router = APIRouter(prefix="/auth", tags=["auth"])
EMERGENT_SESSION_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"
MAX_ATTEMPTS = 5
LOCK_MINUTES = 15


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class GoogleSessionIn(BaseModel):
    session_id: str = Field(min_length=1, max_length=500)


async def build_me(user: dict) -> dict:
    profile = await db.student_profiles.find_one({"user_id": user["id"]}, NO_ID)
    return {
        "id": user["id"], "email": user["email"], "name": user.get("name", ""),
        "picture": user.get("picture", ""), "roles": user["roles"],
        "profile_complete": bool(profile and profile.get("consent_at")),
        "student_name": profile["name"] if profile else None,
    }


@router.post("/login")
async def login(body: LoginIn, request: Request, response: Response):
    email = body.email.strip().lower()
    # Keyed by email only: client IPs rotate behind the ingress
    identifier = f"email:{email}"
    attempt = await db.login_attempts.find_one({"identifier": identifier}, NO_ID)
    if attempt and attempt.get("locked_until") and attempt["locked_until"] > now():
        raise HTTPException(429, "ログイン試行回数が上限に達しました。15分後に再度お試しください")
    user = await db.users.find_one({"email": email})
    if not user or not user.get("password_hash") or not verify_password(body.password, user["password_hash"]):
        count = (attempt or {}).get("count", 0) + 1
        update = {"count": count, "updated_at": now()}
        if count >= MAX_ATTEMPTS:
            update = {"count": 0, "locked_until": now() + timedelta(minutes=LOCK_MINUTES), "updated_at": now()}
        await db.login_attempts.update_one({"identifier": identifier}, {"$set": update}, upsert=True)
        raise HTTPException(401, "メールアドレスまたはパスワードが正しくありません")
    await db.login_attempts.delete_many({"identifier": identifier})
    await create_session(user["id"], response)
    response.headers["Cache-Control"] = "no-store"
    request_user = {k: v for k, v in user.items() if k not in ("_id", "password_hash")}
    request_user["roles"] = (["student"] if "student" in user.get("roles", []) else []) + await staff_roles(email)
    return await build_me(request_user)


@router.post("/google/session")
async def google_session(body: GoogleSessionIn, response: Response):
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get(EMERGENT_SESSION_URL, headers={"X-Session-ID": body.session_id})
    if r.status_code != 200:
        raise HTTPException(401, "Googleログインに失敗しました")
    data = r.json()
    email = data["email"].strip().lower()
    roles_staff = await staff_roles(email)
    existing = await db.users.find_one({"email": email}, {"_id": 0, "password_hash": 0})
    if existing:
        roles = (["student"] if "student" in existing.get("roles", []) else []) + roles_staff
        await db.users.update_one({"id": existing["id"]}, {"$set": {
            "name": data.get("name", ""), "picture": data.get("picture", ""), "roles": roles, "updated_at": now()}})
        user = {**existing, "name": data.get("name", ""), "picture": data.get("picture", ""), "roles": roles}
    else:
        ts = now()
        user = {"id": new_id("user"), "email": email, "name": data.get("name", ""),
                "picture": data.get("picture", ""), "roles": roles_staff, "auth_provider": "google",
                "is_test": False, "created_at": ts, "updated_at": ts}
        await db.users.insert_one(dict(user))
        user.pop("_id", None)
    await create_session(user["id"], response, data["session_token"])
    return await build_me(user)


@router.get("/me")
async def me(user: dict = Depends(get_current_user)):
    return await build_me(user)


@router.post("/logout")
async def logout(request: Request, response: Response):
    token = _token_from(request)
    if token:
        await db.user_sessions.delete_many({"session_token": token})
    response.delete_cookie("session_token", path="/", secure=True, samesite="none")
    return {"ok": True}


@router.post("/start-student")
async def start_student(user: dict = Depends(get_current_user)):
    if "student" not in user["roles"]:
        user["roles"] = ["student"] + user["roles"]
        await db.users.update_one({"id": user["id"]}, {"$set": {"roles": user["roles"], "updated_at": now()}})
    return await build_me(user)
