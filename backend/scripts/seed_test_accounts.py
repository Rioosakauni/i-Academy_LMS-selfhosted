"""Create test accounts (dev only). Usage: cd backend && python -m scripts.seed_test_accounts"""
import asyncio
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / ".env")

from core import db, now, new_id, hash_password  # noqa: E402

ACCOUNTS = [
    ("test.student1@example.com", "テストメンバー1", ["member"], None),
    ("test.student2@example.com", "テストメンバー2", ["member"], None),
    ("test.teacher@example.com", "テストメンター", [], ["mentor"]),
    ("test.admin@example.com", "テスト管理者", [], ["mentor", "admin"]),
    ("test.startup1@example.com", "テストスタートアップ1", [], None),
    ("test.startup2@example.com", "テストスタートアップ2", [], None),
]


async def main():
    password = os.environ["TEST_ACCOUNT_PASSWORD"]
    for email, name, roles, staff in ACCOUNTS:
        ts = now()
        if staff:
            await db.staff_allowlist.update_one(
                {"email": email},
                {"$set": {"roles": staff, "updated_at": ts},
                 "$setOnInsert": {"email": email, "note": "テスト用", "is_test": True, "created_at": ts}},
                upsert=True)
        await db.users.update_one(
            {"email": email},
            {"$set": {"password_hash": hash_password(password), "name": name, "updated_at": ts},
             "$setOnInsert": {"id": new_id("user"), "email": email, "roles": roles + (staff or []),
                              "auth_provider": "password", "is_test": True, "created_at": ts}},
            upsert=True)
        print("ok", email)


if __name__ == "__main__":
    asyncio.run(main())
