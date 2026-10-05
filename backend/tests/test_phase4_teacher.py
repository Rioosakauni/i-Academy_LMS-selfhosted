"""i-academy LMS Phase 4 teacher-side tests.

Covers:
- rubric v2 (comp-6 / comp-7 updated descriptors + comp-7 renamed)
- teacher students list (progress, counts) + detail (404, 403)
- reflections list filter + CSV export (UTF-8 BOM, header)
- ratings per course avg/count
- teacher_assessments: validation + append + visibility isolation from student APIs
- consultations list filter + PATCH status transitions + 404/422/403
"""
import os
from datetime import datetime

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
API = f"{BASE_URL}/api"
PWD = "IAcademy-Test-2026"


def _login(email):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": PWD})
    assert r.status_code == 200, r.text
    return s


@pytest.fixture(scope="module")
def student1(): return _login("test.student1@example.com")


@pytest.fixture(scope="module")
def student2(): return _login("test.student2@example.com")


@pytest.fixture(scope="module")
def teacher(): return _login("test.teacher@example.com")


@pytest.fixture(scope="module")
def student2_uid(student2):
    return student2.get(f"{API}/auth/me").json()["id"]


# ---------- rubric v2 ----------
class TestRubricV2:
    def test_comp6_descriptors(self, student1):
        r = student1.get(f"{API}/masters/competencies")
        assert r.status_code == 200
        comps = {c["id"]: c for c in r.json()}
        c6 = comps["comp-6"]
        assert c6["name"] == "プロトタイプを作る"
        texts = [d["text"] for d in c6["descriptors"]]
        assert texts[0] == "いきなり完成させなくても、試してみる方法があると知っている"
        assert "試作と検証を繰り返す型が身につく" in texts[-1]

    def test_comp7_renamed_and_descriptors(self, student1):
        r = student1.get(f"{API}/masters/competencies").json()
        c7 = next(c for c in r if c["id"] == "comp-7")
        assert c7["name"] == "相反する価値に折り合いをつける"
        texts = [d["text"] for d in c7["descriptors"]]
        assert texts[0].startswith("一つの問題には")
        assert "価値の優先順位" in texts[-1]


# ---------- seed test.student2 data ----------
@pytest.fixture(scope="module")
def seed_student2(student2, student2_uid):
    # Ensure profile exists (persona P05, TEST_学生B)
    s = student2
    me = s.get(f"{API}/auth/me").json()
    if not me.get("profile_completed"):
        cv = "1.0"
        try:
            cv = s.get(f"{API}/masters/consent").json().get("version", "1.0")
        except Exception:
            pass
        r = s.put(f"{API}/student/profile", json={
            "name": "TEST_学生B", "affiliation": "TEST_校", "persona_id": "P05",
            "consent_agreed": True, "consent_version": cv,
        })
        assert r.status_code in (200, 201), r.text

    # Create reflections: course-05 L3(=30%?), course-05 L8(=80%?), course-01 L5
    # The API uses level_id (L1-L10). "progress" in dashboard sums latest level per course / 16 courses.
    # We need: 2 reflections on course-05 (levels 30 then 80 → latest 80), 1 on course-01 level 50
    # Levels are strings L1..L10 → in dashboard pipeline uses "$level" summed. Let's check reflection POST payload.
    def post_refl(course_id, level, summary):
        return s.post(f"{API}/student/courses/{course_id}/reflections", json={
            "summary": summary, "level": level, "rating": 4,
        })

    # Try posting
    r = post_refl("course-05", 30, "TEST_phase4_refl1")
    assert r.status_code in (200, 201), r.text
    r = post_refl("course-05", 80, "TEST_phase4_refl2")
    assert r.status_code in (200, 201), r.text
    r = post_refl("course-01", 50, "TEST_phase4_refl3")
    assert r.status_code in (200, 201), r.text
    return student2_uid


# ---------- teacher students ----------
class TestTeacherStudents:
    def test_students_list_fields(self, teacher, seed_student2):
        uid = seed_student2
        r = teacher.get(f"{API}/teacher/students")
        assert r.status_code == 200
        rows = r.json()
        rec = next((x for x in rows if x["user_id"] == uid), None)
        assert rec is not None, "test.student2 not in teacher students list"
        for key in ("progress", "reflection_count", "assessment_count", "open_consultations"):
            assert key in rec
        assert rec["reflection_count"] >= 3
        assert isinstance(rec["progress"], int)

    def test_student_requires_teacher(self, student1):
        r = student1.get(f"{API}/teacher/students")
        assert r.status_code == 403

    def test_student_detail_ok(self, teacher, seed_student2):
        r = teacher.get(f"{API}/teacher/students/{seed_student2}")
        assert r.status_code == 200
        d = r.json()
        for key in ("user", "profile", "persona", "reflections", "self_assessments",
                    "deliverables", "consultations", "teacher_assessments"):
            assert key in d

    def test_student_detail_404(self, teacher):
        r = teacher.get(f"{API}/teacher/students/nope-xyz")
        assert r.status_code == 404

    def test_student_detail_forbidden(self, student1, seed_student2):
        r = student1.get(f"{API}/teacher/students/{seed_student2}")
        assert r.status_code == 403


# ---------- reflections ----------
class TestReflections:
    def test_filter_by_user(self, teacher, seed_student2):
        r = teacher.get(f"{API}/teacher/reflections", params={"user_id": seed_student2})
        assert r.status_code == 200
        rows = r.json()
        assert all(x["user_id"] == seed_student2 for x in rows)
        assert len(rows) >= 3

    def test_filter_course(self, teacher, seed_student2):
        r = teacher.get(f"{API}/teacher/reflections",
                        params={"user_id": seed_student2, "course_id": "course-05"})
        assert r.status_code == 200
        rows = r.json()
        assert all(x["course_id"] == "course-05" for x in rows)
        assert len(rows) >= 2

    def test_filter_date_range(self, teacher, seed_student2):
        today = datetime.utcnow().strftime("%Y-%m-%d")
        r = teacher.get(f"{API}/teacher/reflections",
                        params={"user_id": seed_student2, "date_from": today, "date_to": today})
        assert r.status_code == 200

    def test_bad_date(self, teacher):
        r = teacher.get(f"{API}/teacher/reflections", params={"date_from": "2026/01/01"})
        assert r.status_code == 422

    def test_csv_export(self, teacher, seed_student2):
        r = teacher.get(f"{API}/teacher/reflections.csv", params={"user_id": seed_student2})
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("text/csv")
        body = r.content.decode("utf-8")
        assert body.startswith("\ufeff")  # BOM
        header_line = body.lstrip("\ufeff").splitlines()[0]
        assert header_line.startswith("日時,学生名")


# ---------- ratings ----------
class TestRatings:
    def test_ratings_shape(self, teacher):
        r = teacher.get(f"{API}/teacher/ratings")
        assert r.status_code == 200
        rows = r.json()
        assert len(rows) >= 1
        for row in rows:
            for key in ("course_id", "title", "avg", "count", "items"):
                assert key in row


# ---------- teacher assessments ----------
class TestTeacherAssessments:
    def test_empty_answers_422(self, teacher, seed_student2):
        r = teacher.post(f"{API}/teacher/assessments", json={
            "student_id": seed_student2, "deliverable_kind": "portfolio",
            "answers": {}, "comment": "TEST_",
        })
        assert r.status_code == 422

    def test_invalid_comp_level_422(self, teacher, seed_student2):
        r = teacher.post(f"{API}/teacher/assessments", json={
            "student_id": seed_student2, "deliverable_kind": "portfolio",
            "answers": {"comp-xxx": "L1"}, "comment": "",
        })
        assert r.status_code == 422

    def test_invalid_level_422(self, teacher, seed_student2):
        r = teacher.post(f"{API}/teacher/assessments", json={
            "student_id": seed_student2, "deliverable_kind": "portfolio",
            "answers": {"comp-1": "L99"}, "comment": "",
        })
        assert r.status_code == 422

    def test_unknown_student_404(self, teacher):
        r = teacher.post(f"{API}/teacher/assessments", json={
            "student_id": "unknown-user", "deliverable_kind": "portfolio",
            "answers": {"comp-1": "L3"}, "comment": "",
        })
        assert r.status_code == 404

    def test_create_appears_in_detail_and_hidden_from_student(self, teacher, student2, seed_student2):
        payload = {
            "student_id": seed_student2, "deliverable_kind": "portfolio",
            "answers": {"comp-1": "L3", "comp-2": "L4"}, "comment": "TEST_phase4_assessment",
        }
        r = teacher.post(f"{API}/teacher/assessments", json=payload)
        assert r.status_code in (200, 201), r.text
        new_id = r.json()["id"]

        # visible in teacher detail
        d = teacher.get(f"{API}/teacher/students/{seed_student2}").json()
        assert any(a["id"] == new_id for a in d["teacher_assessments"])

        # NOT visible via any student endpoint
        for ep in ("/student/deliverables", "/student/self-assessments", "/auth/me"):
            r2 = student2.get(f"{API}{ep}")
            if r2.status_code != 200:
                continue
            text = r2.text
            assert new_id not in text, f"teacher_assessment leaked in {ep}"
            assert "teacher_assessments" not in text.lower() or "teacher_assessment" not in text


# ---------- consultations ----------
@pytest.fixture(scope="module")
def consultation_id(student2):
    r = student2.post(f"{API}/student/consultations", json={
        "course_id": "course-01", "mode": "online", "content": "TEST_phase4_consult",
    })
    assert r.status_code in (200, 201), r.text
    return r.json()["id"]


class TestConsultations:
    def test_student_cannot_list_teacher(self, student1):
        r = student1.get(f"{API}/teacher/consultations")
        assert r.status_code == 403

    def test_list_status_filter(self, teacher, consultation_id):
        r = teacher.get(f"{API}/teacher/consultations", params={"status": "open"})
        assert r.status_code == 200
        rows = r.json()
        assert any(x["id"] == consultation_id for x in rows)
        assert all(x["status"] == "open" for x in rows)

    def test_patch_in_progress_then_done(self, teacher, consultation_id):
        r = teacher.patch(f"{API}/teacher/consultations/{consultation_id}",
                          json={"status": "in_progress"})
        assert r.status_code == 200
        assert r.json()["status"] == "in_progress"

        r = teacher.patch(f"{API}/teacher/consultations/{consultation_id}",
                          json={"status": "done"})
        assert r.status_code == 200
        assert r.json()["status"] == "done"

    def test_invalid_status_422(self, teacher, consultation_id):
        r = teacher.patch(f"{API}/teacher/consultations/{consultation_id}",
                          json={"status": "bogus"})
        assert r.status_code == 422

    def test_patch_unknown_404(self, teacher):
        r = teacher.patch(f"{API}/teacher/consultations/nope-xyz",
                          json={"status": "open"})
        assert r.status_code == 404

    def test_student_cannot_patch(self, student1, consultation_id):
        r = student1.patch(f"{API}/teacher/consultations/{consultation_id}",
                           json={"status": "open"})
        assert r.status_code == 403
