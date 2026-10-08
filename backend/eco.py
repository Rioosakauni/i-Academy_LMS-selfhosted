import random
import re

from fastapi import HTTPException

from core import db, now, new_id

ANON_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
PUBLIC_CONSENT_VERSION = "1.0"
SHARED_ITEMS = ["匿名ID（ランダムに生成された番号。例：M-7F3K）", "興味分野（タグ）", "自己紹介（あなたが書いた文章）", "portfolio（URLまたはテキスト）"]
NOT_SHARED_ITEMS = [
    "氏名", "大学名", "所属", "学年", "メールアドレス", "プロフィール画像", "ユーザーID", "現在のペルソナ",
    "振り返り", "おすすめ度", "「あなたの考え」", "AIフィードバック", "自己アセスメント",
    "メンターによるアセスメント・コンピテンシー評価", "相談内容", "フォーラムの投稿とコメント", "最終成果物の評価",
]
PII_ERROR = "個人が特定される情報は入力できません"
WISH_LABELS = {"want": "インターンを希望する", "considering": "検討中", "no": "今は希望しない"}
VISIBILITY_LABELS = {"private": "非公開", "selected": "承認したスタートアップにだけ公開", "all": "承認済みのすべてのスタートアップに公開"}
_SPLIT = r"[\s　・、,，/／()（）\[\]「」]+"


async def tag_names() -> dict:
    return {t["id"]: t["name"] for t in await db.tags.find({"active": True}, {"_id": 0}).sort("order", 1).to_list(500)}


async def clean_tags(ids: list) -> list:
    names = await tag_names()
    return [t for t in dict.fromkeys(ids) if t in names][:15]


def named(ids: list, names: dict) -> list:
    return [{"id": t, "name": names[t]} for t in ids or [] if t in names]


async def new_anon_id() -> str:
    while True:
        aid = "M-" + "".join(random.choices(ANON_ALPHABET, k=4))
        if not await db.member_public_profiles.find_one({"anon_id": aid}):
            return aid


async def pii_terms(user_id: str) -> list:
    """Registered name / university / affiliation strings of a member (member-side only)."""
    p = await db.student_profiles.find_one({"user_id": user_id}, {"_id": 0, "name": 1, "affiliation": 1}) or {}
    terms = set()
    name, aff = (p.get("name") or "").strip(), (p.get("affiliation") or "").strip()
    if name:
        terms |= {name, re.sub(r"\s+", "", name)}
    if aff:
        terms.add(aff)
        terms |= {t for t in re.split(_SPLIT, aff) if len(t) >= 2}
        terms |= set(re.findall(r"[^\s　・、,，/／()（）]+?大学", aff))
    return sorted((t for t in terms if len(t) >= 2), key=len, reverse=True)


def find_pii(text: str, terms: list) -> bool:
    flat = re.sub(r"\s+", "", text or "").lower()
    return any(re.sub(r"\s+", "", t).lower() in flat for t in terms)


def public_member(p: dict, names: dict) -> dict:
    """The ONLY member shape a startup may receive: anon ID, interests, intro, portfolio."""
    return {"anon_id": p["anon_id"], "interests": named(p.get("interests"), names), "intro": p.get("intro", ""),
            "portfolio_type": p.get("portfolio_type", "text"), "portfolio": p.get("portfolio", "")}


def startup_tags(s: dict, needs: list) -> set:
    return set(s.get("domains", [])) | {t for n in needs if n.get("is_open") for t in n.get("skills", [])}


def matched(member_tags, other_tags: set, names: dict) -> list:
    return [{"id": t, "name": names[t]} for t in member_tags or [] if t in other_tags and t in names]


async def startup_needs(sid: str) -> list:
    return await db.startup_needs.find({"startup_id": sid}, {"_id": 0}).sort("created_at", 1).to_list(100)


def startup_public(s: dict, needs: list, names: dict) -> dict:
    return {"id": s["id"], "org_name": s["org_name"], "description": s.get("description", ""),
            "domains": named(s.get("domains"), names), "location": s.get("location", ""), "website": s.get("website", ""),
            "recruiting_status": s.get("recruiting_status", "open"),
            "needs": [{"id": n["id"], "role": n["role"], "skills": named(n.get("skills"), names),
                       "internship_period": n.get("internship_period", ""), "workload": n.get("workload", ""),
                       "is_open": n.get("is_open", True)} for n in needs]}


async def send_interest(side: str, member_uid: str, anon_id: str, startup_id: str, message: str) -> dict:
    pair = {"member_user_id": member_uid, "startup_id": startup_id}
    if await db.matches.find_one({**pair, "status": "active"}):
        raise HTTPException(409, "すでにマッチしています")
    if await db.match_requests.find_one({**pair, "from_side": side, "status": {"$in": ["pending", "declined"]}}):
        raise HTTPException(409, "すでに「興味あり」を送信済みです")
    ts = now()
    other = "startup" if side == "member" else "member"
    reverse = await db.match_requests.find_one({**pair, "from_side": other, "status": "pending"}, {"_id": 0})
    req = {"id": new_id("mreq"), **pair, "anon_id": anon_id, "from_side": side, "message": message.strip(),
           "status": "accepted" if reverse else "pending", "created_at": ts, "updated_at": ts}
    await db.match_requests.insert_one(dict(req))
    if not reverse:
        return {"matched": False, "request_id": req["id"]}
    await db.match_requests.update_one({"id": reverse["id"]}, {"$set": {"status": "accepted", "updated_at": ts}})
    match = {"id": new_id("match"), **pair, "anon_id": anon_id, "status": "active", "created_at": ts, "updated_at": ts}
    await db.matches.insert_one(dict(match))
    return {"matched": True, "match_id": match["id"]}


async def decline_request(rid: str, owner: dict, from_side: str) -> dict:
    res = await db.match_requests.update_one({"id": rid, **owner, "from_side": from_side, "status": "pending"},
                                             {"$set": {"status": "declined", "updated_at": now()}})
    if not res.matched_count:
        raise HTTPException(404, "リクエストが見つかりません")
    return {"ok": True}


async def get_match(mid: str, owner: dict) -> dict:
    m = await db.matches.find_one({"id": mid, **owner}, {"_id": 0})
    if not m:
        raise HTTPException(404, "マッチが見つかりません")
    return m


async def list_messages(mid: str) -> list:
    rows = await db.messages.find({"match_id": mid}, {"_id": 0}).sort("created_at", 1).to_list(5000)
    return [{"id": r["id"], "sender": r["sender_side"], "body": r["body"], "created_at": r["created_at"]} for r in rows]


async def post_message(m: dict, side: str, body: str) -> dict:
    if m["status"] != "active":
        raise HTTPException(400, "この会話は終了しています")
    body = body.strip()
    if not body:
        raise HTTPException(422, "メッセージを入力してください")
    ts = now()
    doc = {"id": new_id("msg"), "match_id": m["id"], "sender_side": side, "body": body, "created_at": ts}
    await db.messages.insert_one(dict(doc))
    await db.matches.update_one({"id": m["id"]}, {"$set": {"last_message_at": ts, "updated_at": ts}})
    return {"id": doc["id"], "sender": side, "body": body, "created_at": ts}


async def create_report(reporter_side: str, member_uid: str, anon_id: str, startup_id: str, match_id: str | None, reason: str) -> dict:
    ts = now()
    doc = {"id": new_id("rep"), "reporter_side": reporter_side, "member_user_id": member_uid, "anon_id": anon_id,
           "startup_id": startup_id, "match_id": match_id, "reason": reason.strip(), "status": "open", "created_at": ts}
    await db.reports.insert_one(dict(doc))
    return {"ok": True}


async def delete_internships(q: dict) -> None:
    ids = [i["id"] for i in await db.internships.find(q, {"_id": 0, "id": 1}).to_list(100000)]
    await db.internship_status_history.delete_many({"internship_id": {"$in": ids}})
    await db.internship_feedbacks.delete_many({"internship_id": {"$in": ids}})
    await db.internships.delete_many({"id": {"$in": ids}})


async def delete_startup_cascade(sids: list) -> None:
    await delete_internships({"startup_id": {"$in": sids}})
    mids = [m["id"] for m in await db.matches.find({"startup_id": {"$in": sids}}, {"_id": 0, "id": 1}).to_list(100000)]
    await db.messages.delete_many({"match_id": {"$in": mids}})
    for col in ("startup_needs", "profile_view_logs", "match_requests", "matches", "reports", "member_ratings"):
        await db[col].delete_many({"startup_id": {"$in": sids}} if col != "member_ratings" else {"target_type": "startup", "target_id": {"$in": sids}})
    await db.startups.delete_many({"id": {"$in": sids}})
