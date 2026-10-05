"""i-academy LMS Phase 2 backend tests: learning (courses/entries/ai-feedback/reflections) + events.

Important: only 2 real AI calls allowed in total (costs credits).
Uses test.student1 / test.student2 / test.teacher / test.admin seeded accounts.
"""
import json
import os
import time
import uuid

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://lms-i-academy.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
PWD = "IAcademy-Test-2026"
STUDENT1 = "test.student1@example.com"
STUDENT2 = "test.student2@example.com"
TEACHER = "test.teacher@example.com"
ADMIN = "test.admin@example.com"


def _login(email, password=PWD):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return s


@pytest.fixture(scope="module")
def student1():
    return _login(STUDENT1)


@pytest.fixture(scope="module")
def student2():
    return _login(STUDENT2)


@pytest.fixture(scope="module")
def teacher():
    return _login(TEACHER)


@pytest.fixture(scope="module")
def admin():
    return _login(ADMIN)


# ---------- /api/student/courses listing ----------
class TestCoursesList:
    def test_requires_auth(self):
        assert requests.get(f"{API}/student/courses").status_code == 401

    def test_teacher_forbidden(self, teacher):
        assert teacher.get(f"{API}/student/courses").status_code == 403

    def test_student2_sees_persona_and_16_courses_with_one_recommended(self, student2):
        r = student2.get(f"{API}/student/courses")
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["persona"] is not None, "student2 should have persona set in profile"
        persona_id = data["persona"]["id"]
        courses = data["courses"]
        assert len(courses) == 16, f"expected 16 courses got {len(courses)}"
        # Exactly those matching persona have recommended=true
        matching = [c for c in courses if c["persona_id"] == persona_id]
        for c in courses:
            assert c["recommended"] == (c["persona_id"] == persona_id)
            assert "progress" in c
            # ai_prompt and questions must not leak
            assert "ai_prompt" not in c
            assert "questions" not in c
        assert len(matching) >= 1


# ---------- /api/student/courses/{id} detail ----------
class TestCourseDetail:
    def test_404_unknown(self, student2):
        assert student2.get(f"{API}/student/courses/unknown-999").status_code == 404

    def test_detail_returns_full_bundle_no_ai_prompt(self, student2):
        r = student2.get(f"{API}/student/courses/course-05")
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["course"]["id"] == "course-05"
        assert "ai_prompt" not in d["course"], "ai_prompt must not leak to client"
        assert "persona" in d
        assert isinstance(d["materials"], list)
        assert isinstance(d["entries"], dict)
        assert isinstance(d["feedbacks"], list)
        assert isinstance(d["reflections"], list)


# ---------- entries validation ----------
class TestEntries:
    def test_blank_text_422(self, student2):
        # Get a real question id
        d = student2.get(f"{API}/student/courses/course-05").json()
        qid = d["course"]["questions"][0]["id"]
        r = student2.post(f"{API}/student/courses/course-05/entries",
                          json={"question_id": qid, "text": "   "})
        assert r.status_code == 422

    def test_bad_question_id_422(self, student2):
        r = student2.post(f"{API}/student/courses/course-05/entries",
                          json={"question_id": "q_bogus", "text": "テスト考え"})
        assert r.status_code == 422

    def test_entry_persists(self, student2):
        d = student2.get(f"{API}/student/courses/course-05").json()
        qid = d["course"]["questions"][0]["id"]
        marker = f"TEST_思考_{uuid.uuid4().hex[:6]}"
        r = student2.post(f"{API}/student/courses/course-05/entries",
                          json={"question_id": qid, "text": marker})
        assert r.status_code == 200, r.text
        # GET detail → entries[qid] should be the marker (latest)
        d2 = student2.get(f"{API}/student/courses/course-05").json()
        assert d2["entries"].get(qid) == marker


# ---------- reflections validation + persistence ----------
class TestReflections:
    def test_blank_summary_422(self, student2):
        r = student2.post(f"{API}/student/courses/course-05/reflections",
                          json={"summary": "   ", "level": 50, "rating": 3})
        assert r.status_code == 422

    def test_bad_level_422(self, student2):
        r = student2.post(f"{API}/student/courses/course-05/reflections",
                          json={"summary": "まとめ", "level": 70, "rating": 3})
        assert r.status_code == 422

    def test_bad_rating_422(self, student2):
        r = student2.post(f"{API}/student/courses/course-05/reflections",
                          json={"summary": "まとめ", "level": 50, "rating": 6})
        assert r.status_code == 422
        r = student2.post(f"{API}/student/courses/course-05/reflections",
                          json={"summary": "まとめ", "level": 50, "rating": 0})
        assert r.status_code == 422

    def test_create_two_reflections_history_and_latest_progress(self, student2):
        # First
        r1 = student2.post(f"{API}/student/courses/course-05/reflections",
                           json={"summary": "TEST_まとめ1", "level": 30, "rating": 3})
        assert r1.status_code == 200, r1.text
        # Second (latest should win)
        r2 = student2.post(f"{API}/student/courses/course-05/reflections",
                           json={"summary": "TEST_まとめ2", "level": 80, "rating": 5})
        assert r2.status_code == 200, r2.text

        # Detail: history length >=2, progress = latest level (80)
        d = student2.get(f"{API}/student/courses/course-05").json()
        assert len(d["reflections"]) >= 2
        assert d["progress"] == 80
        assert d["reflections"][0]["summary"] in ("TEST_まとめ2",) or d["reflections"][0]["level"] == 80

        # List: progress for course-05 should be 80
        lst = student2.get(f"{API}/student/courses").json()
        c = next(c for c in lst["courses"] if c["id"] == "course-05")
        assert c["progress"] == 80
        assert c["reflection_count"] >= 2


# ---------- isolation ----------
class TestIsolation:
    def test_student1_cannot_see_student2_entries(self, student1, student2):
        d1 = student1.get(f"{API}/student/courses/course-05").json()
        # Student1's entries/reflections/feedbacks must NOT contain student2's TEST_ markers
        s1_entries_values = list(d1["entries"].values())
        for v in s1_entries_values:
            assert not v.startswith("TEST_思考_"), "student1 leaks student2 entry"
        for r in d1["reflections"]:
            assert r["summary"] not in ("TEST_まとめ1", "TEST_まとめ2")


# ---------- events ----------
class TestEvents:
    def test_list_events_requires_auth(self):
        assert requests.get(f"{API}/events").status_code == 401

    def test_student_can_list_events(self, student1):
        r = student1.get(f"{API}/events")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_student_cannot_create_event(self, student1):
        r = student1.post(f"{API}/admin/events",
                          json={"kind": "event", "title": "TEST_x", "url": "https://e.com", "description": ""})
        assert r.status_code == 403

    def test_bad_url_422(self, admin):
        r = admin.post(f"{API}/admin/events",
                       json={"kind": "event", "title": "TEST_x", "url": "ftp://bad", "description": ""})
        assert r.status_code == 422

    def test_bad_kind_422(self, admin):
        r = admin.post(f"{API}/admin/events",
                       json={"kind": "webinar", "title": "TEST_x", "url": "https://e.com", "description": ""})
        assert r.status_code == 422

    def test_admin_create_list_delete(self, admin, student1):
        payload = {"kind": "lecture", "title": f"TEST_evt_{uuid.uuid4().hex[:6]}",
                   "url": "https://example.com/evt", "description": "TEST"}
        c = admin.post(f"{API}/admin/events", json=payload)
        assert c.status_code == 200, c.text
        eid = c.json()["id"]
        try:
            # student sees it
            lst = student1.get(f"{API}/events").json()
            assert any(e["id"] == eid for e in lst)
        finally:
            d = admin.delete(f"{API}/admin/events/{eid}")
            assert d.status_code == 200
            # delete 404
            d2 = admin.delete(f"{API}/admin/events/{eid}")
            assert d2.status_code == 404


# ---------- AI feedback (REAL CALL - max 1 here, 1 reserved for frontend) ----------
class TestAIFeedback:
    def test_streaming_ai_feedback_once(self, student1):
        # Use student1 on course-03 (something not course-05 to avoid conflicts)
        d = student1.get(f"{API}/student/courses/course-03").json()
        qid = d["course"]["questions"][0]["id"]
        payload = {"question_id": qid, "text": "TEST_AI_入力：この問いについての自分の考えです。"}
        with requests.post(f"{API}/student/courses/course-03/ai-feedback",
                           json=payload, cookies=student1.cookies, stream=True, timeout=90) as r:
            assert r.status_code == 200
            assert "text/event-stream" in r.headers.get("content-type", "")
            saw_delta = False
            done_payload = None
            for raw in r.iter_lines(decode_unicode=True):
                if not raw or not raw.startswith("data: "):
                    continue
                evt = json.loads(raw[6:])
                if "delta" in evt:
                    saw_delta = True
                elif evt.get("done"):
                    done_payload = evt["feedback"]
                    break
                elif "error" in evt:
                    pytest.fail(f"AI error: {evt['error']}")
            assert saw_delta, "no delta events received"
            assert done_payload is not None
            assert done_payload["input"] == payload["text"]
            assert len(done_payload["response"]) > 0

        # Verify persisted: detail now has at least one feedback with this input
        d2 = student1.get(f"{API}/student/courses/course-03").json()
        assert any(f["input"] == payload["text"] for f in d2["feedbacks"])


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
