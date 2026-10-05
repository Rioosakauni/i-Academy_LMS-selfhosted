import re
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from core import db, now, require_roles

router = APIRouter(prefix="/admin", tags=["admin"])
admin_only = require_roles("admin")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class StaffIn(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    roles: List[str]
    note: str = Field(default="", max_length=200)

    @field_validator("email")
    @classmethod
    def valid_email(cls, v: str) -> str:
        v = v.strip().lower()
        if not EMAIL_RE.match(v):
            raise ValueError("メールアドレスの形式が正しくありません")
        return v

    @field_validator("roles")
    @classmethod
    def valid_roles(cls, v: List[str]) -> List[str]:
        if not v or any(r not in ("teacher", "admin") for r in v):
            raise ValueError("ロールは teacher / admin から選択してください")
        return list(dict.fromkeys(v))


@router.get("/staff")
async def list_staff(_: dict = Depends(admin_only)):
    return await db.staff_allowlist.find({}, {"_id": 0}).sort("email", 1).to_list(1000)


@router.post("/staff")
async def upsert_staff(body: StaffIn, user: dict = Depends(admin_only)):
    if body.email == user["email"] and "admin" not in body.roles:
        raise HTTPException(400, "自分自身の管理者権限は外せません")
    ts = now()
    await db.staff_allowlist.update_one(
        {"email": body.email},
        {"$set": {"roles": body.roles, "note": body.note, "updated_at": ts, "updated_by": user["id"]},
         "$setOnInsert": {"email": body.email, "is_test": False, "created_at": ts}},
        upsert=True,
    )
    return await db.staff_allowlist.find_one({"email": body.email}, {"_id": 0})


@router.delete("/staff/{email}")
async def delete_staff(email: str, user: dict = Depends(admin_only)):
    email = email.strip().lower()
    if email == user["email"]:
        raise HTTPException(400, "自分自身は削除できません")
    res = await db.staff_allowlist.delete_one({"email": email})
    if not res.deleted_count:
        raise HTTPException(404, "登録が見つかりません")
    return {"ok": True}


@router.get("/db-stats")
async def db_stats(_: dict = Depends(admin_only)):
    names = sorted(await db.list_collection_names())
    return [{"collection": n, "count": await db[n].count_documents({})} for n in names]
