"""
Phase 9: Internship management tests.

Covers:
- Member & Startup GET/POST /matches/{mid}/internship (creation, 409, 404)
- Status flow scheduling -> interning -> continued/ended with history
- Decisions: one-side continue -> interning with other_decided=true; both continue -> continued; any end -> ended
- Feedback endpoint gating & visibility
- Startup responses MUST NOT include member_user_id / user_id / member name / email
- Mentor/admin /mentor/members/{uid}/eco; member/startup forbidden (403)
"""
import os
import re
import requests
import pytest

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
PWD = "IAcademy-Test-2026"

MEMBER_EMAIL = "test.student2@example.com"
MEMBER_UID = "user_dd20583c49e3"
MATCH_ID = "match_cf77318ac0da"
STARTUP_EMAIL = "test.startup2@example.com"

PII_FORBIDDEN_STARTUP_SIDE = [MEMBER_UID, MEMBER_EMAIL, "テストメンバー2", "member_user_id", "user_id"]


def login(email: str) -> requests.Session:
    s = requests.Session()
    r = s.post(f"{BASE}/api/auth/login", json={"email": email, "password": PWD}, timeout=15)
    assert r.status_code == 200, f"login {email} -> {r.status_code} {r.text[:200]}"
    return s


@pytest.fixture(scope="module")
def member():
    return login(MEMBER_EMAIL)


@pytest.fixture(scope="module")
def startup():
    return login(STARTUP_EMAIL)


@pytest.fixture(scope="module")
def mentor_s():
    return login("test.teacher@example.com")


@pytest.fixture(scope="module")
def admin_s():
    return login("test.admin@example.com")


@pytest.fixture(scope="module")
def member1():
    return login("test.student1@example.com")


# ---------- Helpers ----------
def _ensure_fresh(member):
    """If an active (non-ended) internship exists on the match, drive it to ended."""
    r = member.get(f"{BASE}/api/member/matches/{MATCH_ID}/internship")
    assert r.status_code == 200, r.text
    i = r.json().get("internship")
    if i and i["status"] != "ended":
        iid = i["id"]
        if i["status"] == "scheduling":
            # Can't end from scheduling via decision; start first then end
            member.post(f"{BASE}/api/member/internships/{iid}/start",
                        json={"start_date": "2026-01-10", "period": "1か月"})
        member.post(f"{BASE}/api/member/internships/{iid}/decision", json={"decision": "end"})


# ---------- Startup-side payload must not leak member PII ----------
class TestStartupNoPII:
    def test_startup_internship_payload_clean(self, startup, member):
        _ensure_fresh(member)
        # Create a new scheduling internship from member side
        c = member.post(f"{BASE}/api/member/matches/{MATCH_ID}/internship")
        assert c.status_code == 200, c.text
        # Fetch from startup side
        r = startup.get(f"{BASE}/api/startup/matches/{MATCH_ID}/internship")
        assert r.status_code == 200, r.text
        text = r.text
        for term in PII_FORBIDDEN_STARTUP_SIDE:
            assert term not in text, f"PII '{term}' leaked in startup internship payload: {text[:400]}"
        # Keys on startup side must be bounded
        i = r.json()["internship"]
        allowed = {"id", "status", "status_label", "start_date", "period", "history",
                   "my_decision", "other_decided", "feedbacks"}
        assert set(i.keys()).issubset(allowed), f"unexpected keys: {set(i.keys()) - allowed}"


# ---------- Status flow ----------
class TestInternshipFlow:
    def test_full_flow(self, member, startup):
        _ensure_fresh(member)
        # 1. Create scheduling from member
        r = member.post(f"{BASE}/api/member/matches/{MATCH_ID}/internship")
        assert r.status_code == 200
        i = r.json()["internship"]
        iid = i["id"]
        assert i["status"] == "scheduling"
        assert any(h["status"] == "scheduling" for h in i["history"])

        # 2. 409 if trying to create again
        r2 = member.post(f"{BASE}/api/member/matches/{MATCH_ID}/internship")
        assert r2.status_code == 409, r2.text

        # 3. Decision in scheduling -> 400
        r3 = member.post(f"{BASE}/api/member/internships/{iid}/decision", json={"decision": "continue"})
        assert r3.status_code == 400

        # 4. Invalid date -> 422
        r4 = member.post(f"{BASE}/api/member/internships/{iid}/start",
                         json={"start_date": "2026-13-45", "period": "1か月"})
        assert r4.status_code == 422

        # 5. Start properly
        r5 = member.post(f"{BASE}/api/member/internships/{iid}/start",
                         json={"start_date": "2026-02-01", "period": "3か月"})
        assert r5.status_code == 200
        assert r5.json()["internship"]["status"] == "interning"
        assert r5.json()["internship"]["start_date"] == "2026-02-01"

        # 6. Can't start again (status is interning)
        r6 = member.post(f"{BASE}/api/member/internships/{iid}/start",
                         json={"start_date": "2026-02-01", "period": "3か月"})
        assert r6.status_code == 400

        # 7. Member chooses continue -> status stays interning, startup sees other_decided=true
        rm = member.post(f"{BASE}/api/member/internships/{iid}/decision", json={"decision": "continue"})
        assert rm.status_code == 200
        mv = rm.json()["internship"]
        assert mv["status"] == "interning"
        assert mv["my_decision"] == "continue"
        assert mv["other_decided"] is False

        rs = startup.get(f"{BASE}/api/startup/matches/{MATCH_ID}/internship")
        assert rs.status_code == 200
        sv = rs.json()["internship"]
        assert sv["other_decided"] is True
        assert sv["my_decision"] in (None, "")

        # 8. Startup also chooses continue -> status becomes continued, decisions reset
        rs2 = startup.post(f"{BASE}/api/startup/internships/{iid}/decision", json={"decision": "continue"})
        assert rs2.status_code == 200
        assert rs2.json()["internship"]["status"] == "continued"
        assert rs2.json()["internship"]["my_decision"] in (None, "")

        # 9. Feedback not allowed before ended
        rfb = member.put(f"{BASE}/api/member/internships/{iid}/feedback", json={"comment": "x"})
        assert rfb.status_code == 400

        # 10. Member chooses end from continued -> ended
        re_ = member.post(f"{BASE}/api/member/internships/{iid}/decision", json={"decision": "end"})
        assert re_.status_code == 200
        assert re_.json()["internship"]["status"] == "ended"

        # 11. Feedback both sides
        f1 = member.put(f"{BASE}/api/member/internships/{iid}/feedback",
                        json={"comment": "TEST_メンバー振り返り"})
        assert f1.status_code == 200
        assert f1.json()["internship"]["feedbacks"]["mine"]["comment"] == "TEST_メンバー振り返り"

        f2 = startup.put(f"{BASE}/api/startup/internships/{iid}/feedback",
                         json={"comment": "TEST_スタートアップ振り返り"})
        assert f2.status_code == 200

        # 12. Each side sees the OTHER party's comment under feedbacks.other
        v = member.get(f"{BASE}/api/member/matches/{MATCH_ID}/internship").json()["internship"]
        assert v["feedbacks"]["other"]["comment"] == "TEST_スタートアップ振り返り"
        assert v["feedbacks"]["mine"]["comment"] == "TEST_メンバー振り返り"

        # 13. History contains all transitions in order
        statuses = [h["status"] for h in v["history"]]
        assert statuses[0] == "scheduling"
        assert "interning" in statuses
        assert "continued" in statuses
        assert statuses[-1] == "ended"

    def test_recreate_after_end(self, member):
        # Previous test ended the internship; create a new one
        r = member.post(f"{BASE}/api/member/matches/{MATCH_ID}/internship")
        assert r.status_code == 200
        assert r.json()["internship"]["status"] == "scheduling"
        # cleanup: end it
        iid = r.json()["internship"]["id"]
        member.post(f"{BASE}/api/member/internships/{iid}/start",
                    json={"start_date": "2026-03-01", "period": "test"})
        member.post(f"{BASE}/api/member/internships/{iid}/decision", json={"decision": "end"})


# ---------- End from one side ----------
class TestEndByEitherSide:
    def test_startup_end_wins(self, member, startup):
        _ensure_fresh(member)
        r = member.post(f"{BASE}/api/member/matches/{MATCH_ID}/internship")
        iid = r.json()["internship"]["id"]
        member.post(f"{BASE}/api/member/internships/{iid}/start",
                    json={"start_date": "2026-02-10", "period": "1か月"})
        # Member chose continue
        member.post(f"{BASE}/api/member/internships/{iid}/decision", json={"decision": "continue"})
        # Startup chose end -> ended
        rs = startup.post(f"{BASE}/api/startup/internships/{iid}/decision", json={"decision": "end"})
        assert rs.status_code == 200
        assert rs.json()["internship"]["status"] == "ended"


# ---------- Access control: others' match ----------
class TestAccessControl:
    def test_member_other_match_404(self, member1):
        # member1 is not owner of MATCH_ID (which belongs to student2)
        r = member1.get(f"{BASE}/api/member/matches/{MATCH_ID}/internship")
        assert r.status_code == 404

    def test_member_create_other_match_404(self, member1):
        r = member1.post(f"{BASE}/api/member/matches/{MATCH_ID}/internship")
        assert r.status_code == 404


# ---------- Mentor / admin / forbidden roles ----------
class TestMentorEcoEndpoint:
    def test_mentor_can_view(self, mentor_s):
        r = mentor_s.get(f"{BASE}/api/mentor/members/{MEMBER_UID}/eco")
        assert r.status_code == 200, r.text
        d = r.json()
        assert "matches" in d and "pending_requests" in d
        # Should contain the known match
        ids = [m["id"] for m in d["matches"]]
        assert MATCH_ID in ids
        m = next(x for x in d["matches"] if x["id"] == MATCH_ID)
        assert "org_name" in m and "status" in m and "internships" in m
        # Must NOT contain message bodies - scan for any 'body' key or 'sender'
        text = r.text
        assert '"body"' not in text, f"message body leaked: {text[:300]}"
        assert '"sender"' not in text
        # internships should have staff-view keys (decisions dict + feedbacks member/startup)
        if m["internships"]:
            i0 = m["internships"][0]
            assert "decisions" in i0
            assert set(i0["feedbacks"].keys()) <= {"member", "startup"}

    def test_admin_can_view(self, admin_s):
        r = admin_s.get(f"{BASE}/api/mentor/members/{MEMBER_UID}/eco")
        assert r.status_code == 200

    def test_member_forbidden(self, member):
        r = member.get(f"{BASE}/api/mentor/members/{MEMBER_UID}/eco")
        assert r.status_code == 403

    def test_startup_forbidden(self, startup):
        r = startup.get(f"{BASE}/api/mentor/members/{MEMBER_UID}/eco")
        assert r.status_code == 403
