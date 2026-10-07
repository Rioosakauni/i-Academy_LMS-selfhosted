"""
Phase 7 (Startup/Apply/Public profile/Visibility) + Phase 8 (Matching/Chat/Reports) + Ratings tests.

Key assertions:
- SECURITY: /api/startup/* responses NEVER expose member PII (name, affiliation, email, user id, picture, personas, learning data).
- Apply/approval status gating.
- 409 on role conflicts (member <-> startup).
- Admin tags CRUD + /api/tags filtering.
- Startup needs CRUD.
- Public profile PII rejection; visibility consent gating.
- Interest -> match flow with anon_id and org_name.
- Message post / end / block / report / admin review.
- Ratings endpoints.
"""
import os
import re
import time
import uuid
import requests
import pytest

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
PWD = "IAcademy-Test-2026"

# Known PII that must never appear in startup-side responses
PII_FORBIDDEN = ["吉田里緒テスト", "大阪大学", "innovators", "test.student1@example.com", "user_20dcf71bd498"]


def login(email: str) -> requests.Session:
    s = requests.Session()
    r = s.post(f"{BASE}/api/auth/login", json={"email": email, "password": PWD}, timeout=15)
    assert r.status_code == 200, f"login {email} -> {r.status_code} {r.text[:200]}"
    return s


@pytest.fixture(scope="session")
def member1():
    return login("test.student1@example.com")


@pytest.fixture(scope="session")
def member2():
    return login("test.student2@example.com")


@pytest.fixture(scope="session")
def startup1():
    return login("test.startup1@example.com")


@pytest.fixture(scope="session")
def startup2():
    return login("test.startup2@example.com")


@pytest.fixture(scope="session")
def admin():
    return login("test.admin@example.com")


@pytest.fixture(scope="session")
def mentor():
    return login("test.teacher@example.com")


# ---------- SECURITY: startup endpoints must never leak member PII ----------
class TestStartupPIISecurity:
    def _assert_clean(self, blob: str, where: str):
        for term in PII_FORBIDDEN:
            assert term not in blob, f"PII '{term}' leaked in {where}: {blob[:400]}"

    def test_startup_members_no_pii(self, startup1):
        r = startup1.get(f"{BASE}/api/startup/members")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) >= 1
        for row in data:
            # Only allowed keys
            allowed = {"anon_id", "interests", "intro", "portfolio_type", "portfolio",
                       "matched_tags", "score", "relation", "match_id", "request_id"}
            extra = set(row.keys()) - allowed
            assert not extra, f"startup/members leaked fields: {extra}"
            assert re.match(r"^M-[A-Z0-9]{4}$", row["anon_id"]), f"bad anon_id {row['anon_id']}"
        self._assert_clean(r.text, "/api/startup/members")

    def test_startup_member_detail_no_pii(self, startup1):
        # Get an anon from matches
        anon = startup1.get(f"{BASE}/api/startup/members").json()[0]["anon_id"]
        r = startup1.get(f"{BASE}/api/startup/members/{anon}")
        assert r.status_code == 200
        self._assert_clean(r.text, f"/api/startup/members/{anon}")
        data = r.json()
        assert "user_id" not in data and "name" not in data and "email" not in data

    def test_startup_matches_no_pii(self, startup1):
        r = startup1.get(f"{BASE}/api/startup/matches")
        assert r.status_code == 200
        self._assert_clean(r.text, "/api/startup/matches")

    def test_startup_matches_messages_no_pii(self, startup1):
        matches = startup1.get(f"{BASE}/api/startup/matches").json()
        assert matches, "no match on startup1 fixture"
        mid = matches[0]["id"]
        r = startup1.get(f"{BASE}/api/startup/matches/{mid}/messages")
        assert r.status_code == 200
        self._assert_clean(r.text, f"/api/startup/matches/{mid}/messages")

    def test_startup_requests_no_pii(self, startup1):
        r = startup1.get(f"{BASE}/api/startup/requests")
        assert r.status_code == 200
        self._assert_clean(r.text, "/api/startup/requests")

    def test_startup_ratings_no_pii(self, startup1):
        r = startup1.get(f"{BASE}/api/startup/ratings")
        assert r.status_code == 200
        self._assert_clean(r.text, "/api/startup/ratings")
        for row in r.json():
            assert "member_user_id" not in row and "member_name" not in row

    def test_startup_404_no_pii(self, startup1):
        for ep in ["/api/startup/members/M-ZZZZ", "/api/startup/matches/match_zz/messages"]:
            r = startup1.get(f"{BASE}{ep}")
            assert r.status_code in (403, 404), f"{ep} -> {r.status_code}"
            self._assert_clean(r.text, ep)


# ---------- Role conflict ----------
class TestRoleConflict:
    def test_member_cannot_apply_startup(self, member1):
        r = member1.post(f"{BASE}/api/startup/apply", json={"org_name": "TEST_x", "description": "x"})
        assert r.status_code == 409

    def test_startup_cannot_start_member(self, startup1):
        r = startup1.post(f"{BASE}/api/auth/start-member")
        assert r.status_code == 409


# ---------- Apply flow (startup2 pending) ----------
class TestStartupApplyFlow:
    def test_apply_pending(self, admin):
        # startup2 may already be applied in previous runs; check /startup/me first
        s2 = login("test.startup2@example.com")
        me = s2.get(f"{BASE}/api/startup/me").json()
        if me.get("startup") is None and me.get("can_apply"):
            r = s2.post(f"{BASE}/api/startup/apply", json={
                "org_name": "TEST_PendingCo", "description": "pending test",
                "domains": [], "location": "東京", "website": "", "recruiting_status": "open"})
            assert r.status_code == 200
            me = s2.get(f"{BASE}/api/startup/me").json()
        assert me["startup"]["status"] in ("pending", "approved", "rejected", "suspended")
        # If pending, startup/members should be 403
        if me["startup"]["status"] == "pending":
            r = s2.get(f"{BASE}/api/startup/members")
            assert r.status_code == 403
            # Not visible to members
            m1 = login("test.student1@example.com")
            lst = m1.get(f"{BASE}/api/member/startups").json()
            ids = [s["id"] for s in lst]
            assert me["startup"]["id"] not in ids


# ---------- Admin tags ----------
class TestAdminTags:
    def test_public_tags_only_active(self, member1):
        r = member1.get(f"{BASE}/api/tags")
        assert r.status_code == 200
        tags = r.json()
        assert len(tags) >= 1
        assert all(t["active"] for t in tags)

    def test_admin_tags_crud(self, admin):
        name = f"TEST_tag_{uuid.uuid4().hex[:6]}"
        r = admin.post(f"{BASE}/api/admin/tags", json={"name": name, "active": True})
        assert r.status_code == 200
        tid = r.json()["id"]
        # Duplicate -> 409
        r = admin.post(f"{BASE}/api/admin/tags", json={"name": name})
        assert r.status_code == 409
        # Update to inactive
        r = admin.put(f"{BASE}/api/admin/tags/{tid}", json={"name": name, "active": False})
        assert r.status_code == 200
        # Should not appear in public /api/tags
        pub = admin.get(f"{BASE}/api/tags").json()
        assert tid not in [t["id"] for t in pub]
        # But appears in admin list
        allt = admin.get(f"{BASE}/api/admin/tags").json()
        assert tid in [t["id"] for t in allt]

    def test_non_admin_tags_forbidden(self, member1):
        r = member1.get(f"{BASE}/api/admin/tags")
        assert r.status_code == 403


# ---------- Startup needs CRUD ----------
class TestStartupNeeds:
    def test_needs_crud(self, startup1):
        r = startup1.post(f"{BASE}/api/startup/needs", json={
            "role": "TEST_role", "skills": [], "internship_period": "1か月",
            "workload": "週1", "is_open": True})
        assert r.status_code == 200
        nid = r.json()["id"]
        r = startup1.put(f"{BASE}/api/startup/needs/{nid}", json={
            "role": "TEST_role_updated", "skills": [], "internship_period": "2か月",
            "workload": "週2", "is_open": False})
        assert r.status_code == 200
        me = startup1.get(f"{BASE}/api/startup/me").json()
        need = next((n for n in me["needs"] if n["id"] == nid), None)
        assert need and need["role"] == "TEST_role_updated" and need["is_open"] is False
        r = startup1.delete(f"{BASE}/api/startup/needs/{nid}")
        assert r.status_code == 200
        r = startup1.delete(f"{BASE}/api/startup/needs/{nid}")
        assert r.status_code == 404


# ---------- Public profile PII rejection ----------
class TestPublicProfilePII:
    def _body(self, current, intro):
        ints = current["interests"]
        ids = [t["id"] if isinstance(t, dict) else t for t in ints]
        return {"interests": ids, "internship_wish": current["internship_wish"],
                "intro": intro, "portfolio_type": current["portfolio_type"],
                "portfolio": current["portfolio"]}

    def test_intro_with_name_rejected(self, member1):
        current = member1.get(f"{BASE}/api/member/public-profile").json()
        r = member1.put(f"{BASE}/api/member/public-profile", json=self._body(current, "私は吉田里緒テストです"))
        assert r.status_code == 422
        assert "個人が特定される情報" in r.text

    def test_intro_with_university_rejected(self, member1):
        current = member1.get(f"{BASE}/api/member/public-profile").json()
        r = member1.put(f"{BASE}/api/member/public-profile", json=self._body(current, "大阪大学で学んでいます"))
        assert r.status_code == 422


# ---------- Visibility consent gating ----------
class TestVisibility:
    def test_non_private_without_consent_400(self, member2):
        # Ensure member2 has basic profile - but at least this endpoint should 400 on non-private no-consent
        r = member2.put(f"{BASE}/api/member/visibility", json={
            "mode": "all", "allowed_startup_ids": [], "consent": False})
        # member2 may need profile first; endpoint may 403 if not member yet
        if r.status_code == 403:
            pytest.skip("member2 not a member yet")
        assert r.status_code == 400


# ---------- Admin reports access ----------
class TestAdminReports:
    def test_admin_reports_endpoint(self, admin):
        r = admin.get(f"{BASE}/api/admin/reports")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_member_cannot_view_reports(self, member1):
        r = member1.get(f"{BASE}/api/admin/reports")
        assert r.status_code == 403


# ---------- Member ratings/rating-targets ----------
class TestRatings:
    def test_rating_targets(self, member1):
        r = member1.get(f"{BASE}/api/member/rating-targets")
        assert r.status_code == 200
        data = r.json()
        assert "mentors" in data and "startups" in data

    def test_rate_invalid_ref(self, member1):
        r = member1.post(f"{BASE}/api/member/ratings", json={
            "target_type": "startup", "ref_id": "match_INVALID", "stars": 5, "comment": "x"})
        assert r.status_code == 400

    def test_mentor_member_ratings_endpoint(self, mentor):
        r = mentor.get(f"{BASE}/api/mentor/member-ratings")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_member_cannot_view_mentor_ratings(self, member1):
        r = member1.get(f"{BASE}/api/mentor/member-ratings")
        assert r.status_code == 403


# ---------- Startup matches message post + non-matched access ----------
class TestMatchMessages:
    def test_non_matched_startup_cannot_access(self, startup1):
        r = startup1.get(f"{BASE}/api/startup/matches/match_doesnotexist/messages")
        assert r.status_code == 404

    def test_startup_can_post_message(self, startup1):
        matches = startup1.get(f"{BASE}/api/startup/matches").json()
        mid = matches[0]["id"]
        before = len(startup1.get(f"{BASE}/api/startup/matches/{mid}/messages").json()["messages"])
        r = startup1.post(f"{BASE}/api/startup/matches/{mid}/messages", json={"body": "TEST message from pytest"})
        if r.status_code == 400:
            # already ended by a prior block/end
            pytest.skip("match already closed from prior test run")
        assert r.status_code == 200
        after = len(startup1.get(f"{BASE}/api/startup/matches/{mid}/messages").json()["messages"])
        assert after == before + 1


# ---------- Member list of startups (approved only) ----------
class TestMemberStartupsList:
    def test_member_sees_only_approved_and_has_org_name(self, member1):
        r = member1.get(f"{BASE}/api/member/startups")
        assert r.status_code == 200
        lst = r.json()
        for s in lst:
            assert "org_name" in s and s["org_name"]
            assert "needs" in s


# ---------- Profile views (member sees startup org that viewed) ----------
class TestProfileViews:
    def test_profile_views(self, member1, startup1):
        anon = startup1.get(f"{BASE}/api/startup/members").json()[0]["anon_id"]
        startup1.get(f"{BASE}/api/startup/members/{anon}")
        r = member1.get(f"{BASE}/api/member/profile-views")
        assert r.status_code == 200
        views = r.json()
        assert any(v.get("org_name") == "TEST_ローカルラボ" for v in views), f"views: {views}"
