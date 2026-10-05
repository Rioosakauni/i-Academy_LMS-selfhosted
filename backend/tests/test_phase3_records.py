"""Phase 3 backend regression: forum, consultations, self-assessments, deliverables."""
import os
import time
import pytest
import requests
from pathlib import Path

def _load_env():
    p = Path("/app/frontend/.env")
    for line in p.read_text().splitlines():
        if line.startswith("REACT_APP_BACKEND_URL="):
            return line.split("=", 1)[1].strip()
    raise RuntimeError("REACT_APP_BACKEND_URL not found")

BASE = os.environ.get("REACT_APP_BACKEND_URL", _load_env()).rstrip("/")
API = f"{BASE}/api"
PWD = "IAcademy-Test-2026"


# ---------- Auth helpers ----------
def _login(email: str) -> requests.Session:
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": PWD}, timeout=20)
    assert r.status_code == 200, f"login failed for {email}: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="module")
def s1():
    return _login("test.student1@example.com")


@pytest.fixture(scope="module")
def s2():
    return _login("test.student2@example.com")


@pytest.fixture(scope="module")
def teacher():
    return _login("test.teacher@example.com")


@pytest.fixture(scope="module")
def anon():
    return requests.Session()


# ---------- FORUM ----------
class TestForum:
    def test_unauth_blocked(self, anon):
        assert anon.get(f"{API}/forum/posts").status_code == 401

    def test_learning_requires_course(self, s2):
        r = s2.post(f"{API}/forum/posts", json={"kind": "learning", "body": "TEST_no_course"})
        assert r.status_code == 422

    def test_learning_bad_course(self, s2):
        r = s2.post(f"{API}/forum/posts", json={"kind": "learning", "course_id": "course-999", "body": "TEST_bad"})
        assert r.status_code == 422

    def test_blank_body(self, s2):
        r = s2.post(f"{API}/forum/posts", json={"kind": "idea", "body": "   "})
        assert r.status_code == 422

    def test_student_post_learning(self, s2):
        r = s2.post(f"{API}/forum/posts", json={"kind": "learning", "course_id": "course-05",
                                                "body": "TEST_learning_from_student2"})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["kind"] == "learning"
        assert d["course_id"] == "course-05"
        assert d["author_role"] == "student"
        assert d["comment_count"] == 0
        pytest.post_id = d["id"]

    def test_list_filter_kind_course(self, s2):
        r = s2.get(f"{API}/forum/posts", params={"kind": "learning", "course_id": "course-05"})
        assert r.status_code == 200
        posts = r.json()
        assert any(p["id"] == pytest.post_id for p in posts)
        assert all(p["kind"] == "learning" and p["course_id"] == "course-05" for p in posts)
        # course_title injected
        p0 = next(p for p in posts if p["id"] == pytest.post_id)
        assert p0.get("course_title")

    def test_teacher_can_post_and_role(self, teacher):
        r = teacher.post(f"{API}/forum/posts", json={"kind": "idea", "body": "TEST_teacher_idea"})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["author_role"] == "teacher"
        pytest.teacher_post_id = d["id"]

    def test_comment_404(self, s2):
        r = s2.post(f"{API}/forum/posts/post_doesnotexist/comments", json={"body": "x"})
        assert r.status_code == 404

    def test_comment_create_and_list(self, s1, teacher):
        pid = pytest.post_id
        r = s1.post(f"{API}/forum/posts/{pid}/comments", json={"body": "TEST_reply_s1"})
        assert r.status_code == 200
        assert r.json()["author_role"] == "student"
        r2 = teacher.post(f"{API}/forum/posts/{pid}/comments", json={"body": "TEST_reply_teacher"})
        assert r2.status_code == 200
        assert r2.json()["author_role"] == "teacher"
        lst = teacher.get(f"{API}/forum/posts/{pid}/comments").json()
        assert len(lst) >= 2
        # post comment_count updated
        posts = teacher.get(f"{API}/forum/posts", params={"kind": "learning"}).json()
        p = next(p for p in posts if p["id"] == pid)
        assert p["comment_count"] >= 2

    def test_comment_blank_422(self, s2):
        r = s2.post(f"{API}/forum/posts/{pytest.post_id}/comments", json={"body": "   "})
        assert r.status_code == 422


# ---------- CONSULTATIONS ----------
class TestConsultations:
    def test_teacher_forbidden(self, teacher):
        r = teacher.post(f"{API}/student/consultations",
                         json={"mode": "online", "content": "x"})
        assert r.status_code == 403
        assert teacher.get(f"{API}/student/consultations").status_code == 403

    def test_create_online(self, s2):
        r = s2.post(f"{API}/student/consultations",
                    json={"course_id": "course-05", "mode": "online", "content": "TEST_consult_online"})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["mode"] == "online" and d["mode_label"] == "オンライン面談"
        assert d["status"] == "open"
        assert d["user_id"]  # has owner

    def test_bad_mode(self, s2):
        r = s2.post(f"{API}/student/consultations", json={"mode": "chat", "content": "x"})
        assert r.status_code == 422

    def test_blank_content(self, s2):
        r = s2.post(f"{API}/student/consultations", json={"mode": "offline", "content": "   "})
        assert r.status_code == 422

    def test_invalid_course(self, s2):
        r = s2.post(f"{API}/student/consultations",
                    json={"course_id": "course-999", "mode": "online", "content": "x"})
        assert r.status_code == 422

    def test_isolation(self, s1, s2):
        s2.post(f"{API}/student/consultations",
                json={"mode": "offline", "content": "TEST_s2_only"})
        s1_list = s1.get(f"{API}/student/consultations").json()
        s2_list = s2.get(f"{API}/student/consultations").json()
        assert all(c["content"] != "TEST_s2_only" for c in s1_list)
        assert any(c["content"] == "TEST_s2_only" for c in s2_list)


# ---------- SELF-ASSESSMENTS ----------
def _full_answers():
    return {f"comp-{i}": "L3" for i in range(1, 8)}


class TestSelfAssessment:
    def test_missing_422_with_names(self, s2):
        r = s2.post(f"{API}/student/self-assessments", json={"answers": {"comp-1": "L2"}})
        assert r.status_code == 422
        # error detail should mention a competency name
        assert "未回答" in r.text

    def test_invalid_level(self, s2):
        ans = _full_answers()
        ans["comp-3"] = "L9"
        r = s2.post(f"{API}/student/self-assessments", json={"answers": ans})
        assert r.status_code == 422

    def test_create_appends(self, s2):
        before = len(s2.get(f"{API}/student/self-assessments").json())
        r = s2.post(f"{API}/student/self-assessments", json={"answers": _full_answers()})
        assert r.status_code == 200, r.text
        d = r.json()
        assert len(d["answers"]) == 7
        assert all("competency_name" in a and "level_name" in a for a in d["answers"])
        time.sleep(0.05)
        ans2 = _full_answers()
        ans2["comp-1"] = "L5"
        r2 = s2.post(f"{API}/student/self-assessments", json={"answers": ans2})
        assert r2.status_code == 200
        after = s2.get(f"{API}/student/self-assessments").json()
        assert len(after) == before + 2
        # ascending by created_at
        assert after[-1]["id"] == r2.json()["id"]

    def test_isolation(self, s1, s2):
        s1_hist = s1.get(f"{API}/student/self-assessments").json()
        s2_hist = s2.get(f"{API}/student/self-assessments").json()
        s1_ids = {d["id"] for d in s1_hist}
        s2_ids = {d["id"] for d in s2_hist}
        assert not (s1_ids & s2_ids)


# ---------- DELIVERABLES ----------
class TestDeliverables:
    def test_both_empty_422(self, s2):
        r = s2.post(f"{API}/student/deliverables", json={"kind": "portfolio", "url": "", "text": ""})
        assert r.status_code == 422

    def test_bad_url(self, s2):
        r = s2.post(f"{API}/student/deliverables",
                    json={"kind": "portfolio", "url": "ftp://x.com"})
        assert r.status_code == 422

    def test_bad_kind(self, s2):
        r = s2.post(f"{API}/student/deliverables",
                    json={"kind": "resume", "text": "x"})
        assert r.status_code == 422

    def test_versions_latest(self, s2):
        s2.post(f"{API}/student/deliverables",
                json={"kind": "portfolio", "url": "https://example.com/TEST_v1"})
        time.sleep(0.05)
        s2.post(f"{API}/student/deliverables",
                json={"kind": "portfolio", "url": "https://example.com/TEST_v2"})
        lst = s2.get(f"{API}/student/deliverables").json()
        kinds = {d["kind"]: d for d in lst}
        assert set(kinds) == {"portfolio", "pitch_slide", "project_progress"}
        p = kinds["portfolio"]
        assert p["versions"] >= 2
        assert p["latest"]["url"] == "https://example.com/TEST_v2"

    def test_text_only_ok(self, s2):
        r = s2.post(f"{API}/student/deliverables",
                    json={"kind": "pitch_slide", "text": "TEST_only_text"})
        assert r.status_code == 200
