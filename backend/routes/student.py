from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from core import db, now, require_roles

router = APIRouter(prefix="/student", tags=["student"])
CONCERNS = {"career": "進路", "job": "就職", "research": "研究", "other": "その他"}
student_only = require_roles("student")


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    affiliation: str = Field(min_length=1, max_length=100)
    persona_id: str = Field(min_length=1, max_length=20)
    concerns: List[str] = Field(default_factory=list)
    concern_other: str = Field(default="", max_length=500)
    consent_agreed: bool = False

    @field_validator("name", "affiliation", "concern_other")
    @classmethod
    def strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("concerns")
    @classmethod
    def valid_concerns(cls, v: List[str]) -> List[str]:
        if any(c not in CONCERNS for c in v):
            raise ValueError("悩みの選択肢が不正です")
        return list(dict.fromkeys(v))


@router.get("/profile")
async def get_profile(user: dict = Depends(student_only)):
    return await db.student_profiles.find_one({"user_id": user["id"]}, {"_id": 0})


@router.put("/profile")
async def save_profile(body: ProfileIn, user: dict = Depends(student_only)):
    if not body.name or not body.affiliation:
        raise HTTPException(422, "名前と所属は必須です")
    if not await db.personas.find_one({"id": body.persona_id, "active": True}):
        raise HTTPException(422, "現在地を選択してください")
    if "other" in body.concerns and not body.concern_other:
        raise HTTPException(422, "「その他」を選んだ場合は内容を記入してください")
    consent = await db.consent_documents.find_one({"is_current": True}, {"_id": 0})
    existing = await db.student_profiles.find_one({"user_id": user["id"]}, {"_id": 0})
    ts = now()
    data = body.model_dump(exclude={"consent_agreed"})
    if not body.concerns or "other" not in body.concerns:
        data["concern_other"] = ""
    needs_consent = not existing or existing.get("consent_version") != consent["version"]
    if needs_consent and not body.consent_agreed:
        raise HTTPException(422, "データプライバシーへの同意が必要です")
    if needs_consent:
        data.update({"consent_at": ts, "consent_version": consent["version"]})
        await db.consent_records.insert_one({"user_id": user["id"], "consent_version": consent["version"],
                                             "agreed_at": ts, "created_at": ts, "updated_at": ts})
    await db.student_profiles.update_one(
        {"user_id": user["id"]},
        {"$set": {**data, "updated_at": ts}, "$setOnInsert": {"user_id": user["id"], "created_at": ts}},
        upsert=True,
    )
    profile = await db.student_profiles.find_one({"user_id": user["id"]}, {"_id": 0})
    # Keep every version of the profile as history (never overwritten)
    await db.student_profile_history.insert_one({**profile, "snapshot_at": ts, "created_at": ts, "updated_at": ts})
    return await db.student_profiles.find_one({"user_id": user["id"]}, {"_id": 0})
