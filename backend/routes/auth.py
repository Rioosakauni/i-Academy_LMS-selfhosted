import logging
import os
import secrets
from datetime import timedelta
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Request, Response, HTTPException, Depends
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from core import (db, now, new_id, NO_ID, verify_password, create_session, staff_roles, merged_roles,
                  get_current_user, _token_from)

router = APIRouter(prefix="/auth", tags=["auth"])
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
STATE_COOKIE = "oauth_state"
STATE_COOKIE_PATH = "/api/auth/google"
log = logging.getLogger(__name__)
MAX_ATTEMPTS = 5
LOCK_MINUTES = 15


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200)


async def build_me(user: dict) -> dict:
    profile = await db.student_profiles.find_one({"user_id": user["id"]}, NO_ID)
    startup = await db.startups.find_one({"user_id": user["id"]}, {"_id": 0, "status": 1, "org_name": 1})
    return {
        "id": user["id"], "email": user["email"], "name": user.get("name", ""),
        "picture": user.get("picture", ""), "roles": user["roles"],
        "profile_complete": bool(profile and profile.get("consent_at")),
        "member_name": profile["name"] if profile else None,
        "startup_status": startup["status"] if startup else None,
        "org_name": startup["org_name"] if startup else None,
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
    request_user["roles"] = await merged_roles(request_user)
    return await build_me(request_user)


def _allowed_domains() -> list:
    return [d.strip().lower().lstrip("@") for d in os.environ.get("GOOGLE_ALLOWED_DOMAINS", "").split(",") if d.strip()]


async def _email_allowed(email: str) -> bool:
    domains = _allowed_domains()
    if not domains or email.rsplit("@", 1)[-1] in domains:
        return True
    # 許可ドメイン外でも、管理者が許可リストに登録したメンター・管理者はログインできる
    return bool(await staff_roles(email))


async def upsert_google_user(data: dict) -> dict:
    email = data["email"].strip().lower()
    name, picture = data.get("name", ""), data.get("picture", "")
    existing = await db.users.find_one({"email": email}, {"_id": 0, "password_hash": 0})
    if existing:
        roles = await merged_roles(existing)
        await db.users.update_one({"id": existing["id"]}, {"$set": {
            "name": name, "picture": picture, "roles": roles, "updated_at": now()}})
        return {**existing, "name": name, "picture": picture, "roles": roles}
    ts = now()
    user = {"id": new_id("user"), "email": email, "name": name, "picture": picture,
            "roles": await staff_roles(email), "auth_provider": "google",
            "is_test": False, "created_at": ts, "updated_at": ts}
    await db.users.insert_one(dict(user))
    user.pop("_id", None)
    return user


def _frontend_url() -> str:
    return os.environ["FRONTEND_URL"].rstrip("/")


@router.get("/google/start")
async def google_start():
    state = secrets.token_urlsafe(32)
    params = {
        "client_id": os.environ["GOOGLE_CLIENT_ID"],
        "redirect_uri": os.environ["GOOGLE_REDIRECT_URI"],
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "prompt": "select_account",
    }
    domains = _allowed_domains()
    if len(domains) == 1:
        params["hd"] = domains[0]  # Googleのアカウント選択画面を大学ドメインに寄せる（判定はcallback側で行う）
    resp = RedirectResponse(f"{GOOGLE_AUTH_URL}?{urlencode(params)}", status_code=302)
    resp.set_cookie(STATE_COOKIE, state, httponly=True, secure=True, samesite="lax", max_age=600, path=STATE_COOKIE_PATH)
    return resp


@router.get("/google/callback")
async def google_callback(request: Request, code: str | None = None, state: str | None = None, error: str | None = None):
    def fail(reason: str) -> RedirectResponse:
        r = RedirectResponse(f"{_frontend_url()}/#login_error={reason}", status_code=302)
        r.delete_cookie(STATE_COOKIE, path=STATE_COOKIE_PATH)
        return r

    expected = request.cookies.get(STATE_COOKIE)
    if error or not code or not state or not expected or not secrets.compare_digest(state, expected):
        return fail("google")
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            tok = await client.post(GOOGLE_TOKEN_URL, data={
                "code": code,
                "client_id": os.environ["GOOGLE_CLIENT_ID"],
                "client_secret": os.environ["GOOGLE_CLIENT_SECRET"],
                "redirect_uri": os.environ["GOOGLE_REDIRECT_URI"],
                "grant_type": "authorization_code",
            })
            tok.raise_for_status()
            info = await client.get(GOOGLE_USERINFO_URL, headers={"Authorization": f"Bearer {tok.json()['access_token']}"})
            info.raise_for_status()
            data = info.json()
    except Exception:
        log.exception("Google OAuth token exchange failed")
        return fail("google")
    if not data.get("email") or not data.get("email_verified"):
        return fail("google")
    if not await _email_allowed(data["email"].strip().lower()):
        return fail("domain")
    user = await upsert_google_user(data)
    resp = RedirectResponse(f"{_frontend_url()}/dashboard#login=google", status_code=302)
    resp.delete_cookie(STATE_COOKIE, path=STATE_COOKIE_PATH)
    await create_session(user["id"], resp)
    return resp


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


@router.post("/start-member")
async def start_member(user: dict = Depends(get_current_user)):
    if "startup" in user["roles"]:
        raise HTTPException(409, "スタートアップのアカウントではメンバーとして利用できません。別のアカウントでログインしてください")
    if "member" not in user["roles"]:
        user["roles"] = ["member"] + user["roles"]
        await db.users.update_one({"id": user["id"]}, {"$set": {"roles": user["roles"], "updated_at": now()}})
    return await build_me(user)
