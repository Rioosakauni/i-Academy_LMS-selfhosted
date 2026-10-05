"""Delete test users (is_test=true) and all their data. Masters/seed data are kept.
Usage: cd backend && python -m scripts.purge_test_data [--name 最終確認 --name ddd] [--yes]
--name additionally targets students whose profile name exactly matches (e.g. dummy inputs)."""
import argparse
import asyncio
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / ".env")

from core import db, purge_users  # noqa: E402


async def main(names, yes):
    ids = {u["id"] for u in await db.users.find({"is_test": True}, {"id": 1}).to_list(10000)}
    if names:
        ids |= {p["user_id"] for p in await db.student_profiles.find({"name": {"$in": names}}, {"user_id": 1}).to_list(10000)}
    print(f"対象ユーザー: {len(ids)}件")
    if not ids or not yes:
        print("削除するには --yes を付けて実行してください" if ids else "対象なし")
        return
    print(await purge_users(list(ids)))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", action="append", default=[])
    ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()
    asyncio.run(main(a.name, a.yes))
