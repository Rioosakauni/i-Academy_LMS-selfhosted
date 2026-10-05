from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from core import db, now, new_id, require_roles

router = APIRouter(prefix="/forum", tags=["forum"])
member = require_roles("student", "teacher", "admin")
KINDS = {"learning": "学習コメント", "ichallenge": "i-challengeの内容共有", "idea": "ビジネスアイデア共有"}


def _clean(v: str) -> str:
    if not v.strip():
        raise ValueError("本文を入力してください")
    return v.strip()


class PostIn(BaseModel):
    kind: Literal["learning", "ichallenge", "idea"]
    course_id: str | None = Field(default=None, max_length=50)
    body: str = Field(min_length=1, max_length=4000)

    @field_validator("body")
    @classmethod
    def not_blank(cls, v: str) -> str:
        return _clean(v)


class CommentIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)

    @field_validator("body")
    @classmethod
    def not_blank(cls, v: str) -> str:
        return _clean(v)


async def _author(user: dict) -> dict:
    is_staff = bool({"teacher", "admin"} & set(user["roles"]))
    name = user.get("name") or "教員"
    if not is_staff:
        profile = await db.student_profiles.find_one({"user_id": user["id"]}, {"_id": 0, "name": 1})
        name = profile["name"] if profile else "学生"
    return {"author_id": user["id"], "author_name": name, "author_role": "teacher" if is_staff else "student"}


@router.get("/posts")
async def list_posts(kind: str | None = None, course_id: str | None = None, _: dict = Depends(member)):
    q = {}
    if kind:
        q["kind"] = kind
    if course_id:
        q["course_id"] = course_id
    posts = await db.forum_posts.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)
    ids = [p["id"] for p in posts]
    counts = {r["_id"]: r["n"] for r in await db.forum_comments.aggregate(
        [{"$match": {"post_id": {"$in": ids}}}, {"$group": {"_id": "$post_id", "n": {"$sum": 1}}}]).to_list(500)}
    titles = {c["id"]: c["title"] for c in await db.courses.find({}, {"_id": 0, "id": 1, "title": 1}).to_list(200)}
    for p in posts:
        p["comment_count"] = counts.get(p["id"], 0)
        p["course_title"] = titles.get(p.get("course_id"))
    return posts


@router.post("/posts")
async def create_post(body: PostIn, user: dict = Depends(member)):
    if body.kind == "learning":
        if not body.course_id or not await db.courses.find_one({"id": body.course_id}):
            raise HTTPException(422, "学習コメントには講座（#）を選択してください")
    ts = now()
    doc = {"id": new_id("post"), **await _author(user), "kind": body.kind, "kind_label": KINDS[body.kind],
           "course_id": body.course_id if body.kind == "learning" else None, "body": body.body,
           "created_at": ts, "updated_at": ts}
    await db.forum_posts.insert_one(dict(doc))
    return {**doc, "comment_count": 0}


@router.get("/posts/{pid}/comments")
async def list_comments(pid: str, _: dict = Depends(member)):
    return await db.forum_comments.find({"post_id": pid}, {"_id": 0}).sort("created_at", 1).to_list(1000)


@router.post("/posts/{pid}/comments")
async def create_comment(pid: str, body: CommentIn, user: dict = Depends(member)):
    if not await db.forum_posts.find_one({"id": pid}):
        raise HTTPException(404, "投稿が見つかりません")
    ts = now()
    doc = {"id": new_id("cmt"), "post_id": pid, **await _author(user), "body": body.body, "created_at": ts, "updated_at": ts}
    await db.forum_comments.insert_one(dict(doc))
    return doc
