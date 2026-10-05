"""Delete test users (is_test=true) and all their data. Masters/seed data are kept.
Usage: cd backend && python -m scripts.purge_test_data [--name 最終確認 --name ddd] [--yes]
--name additionally targets students whose profile name exactly matches (e.g. dummy inputs)."""
import argparse
import asyncio
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / ".env")

from core import db, USER_DATA_COLLECTIONS  # noqa: E402


async def main(names, yes):
    ids = {u["id"] for u in await db.users.find({"is_test": True}, {"id": 1}).to_list(10000)}
    if names:
        ids |= {p["user_id"] for p in await db.student_profiles.find({"name": {"$in": names}}, {"user_id": 1}).to_list(10000)}
    print(f"対象ユーザー: {len(ids)}件")
    if not ids or not yes:
        print("削除するには --yes を付けて実行してください" if ids else "対象なし")
        return
    for col in USER_DATA_COLLECTIONS:
        field = "user_id"
        res = await db[col].delete_many({"$or": [{field: {"$in": list(ids)}}, {"author_id": {"$in": list(ids)}},
                                                 {"student_id": {"$in": list(ids)}}]})
        print(col, res.deleted_count)
    print("users", (await db.users.delete_many({"id": {"$in": list(ids)}})).deleted_count)
    print("staff_allowlist", (await db.staff_allowlist.delete_many({"is_test": True})).deleted_count)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", action="append", default=[])
    ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()
    asyncio.run(main(a.name, a.yes))
