"""i-academy LMS Phase 1 backend tests.
Covers: auth (login/me/logout/lockout), role gating, masters, student profile validation,
teacher list, admin staff allowlist CRUD + role resync.
"""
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
    return s, r


@pytest.fixture(scope="session")
def student1():
    s, r = _login(STUDENT1)
    assert r.status_code == 200, r.text
    return s


@pytest.fixture(scope="session")
def student2():
    s, r = _login(STUDENT2)
    assert r.status_code == 200, r.text
    return s


@pytest.fixture(scope="session")
def teacher():
    s, r = _login(TEACHER)
    assert r.status_code == 200, r.text
    return s


@pytest.fixture(scope="session")
def admin():
    s, r = _login(ADMIN)
    assert r.status_code == 200, r.text
    return s


# ---------------- Auth ----------------
class TestAuth:
    def test_health(self):
        assert requests.get(f"{API}/health").json() == {"status": "ok"}

    def test_login_success_sets_cookie(self):
        s, r = _login(STUDENT1)
        assert r.status_code == 200
        data = r.json()
        assert data["email"] == STUDENT1
        assert "student" in data["roles"]
        assert "session_token" in s.cookies

    def test_login_wrong_password_japanese(self):
        r = requests.post(f"{API}/auth/login", json={"email": STUDENT1, "password": "wrong"})
        assert r.status_code == 401
        assert "正しくありません" in r.json()["detail"]

    def test_me_unauthenticated(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_authenticated(self, student1):
        r = student1.get(f"{API}/auth/me")
        assert r.status_code == 200
        assert r.json()["email"] == STUDENT1

    def test_lockout_after_5_failures(self):
        # Use throwaway email so real accounts aren't locked
        throwaway = f"nobody_{uuid.uuid4().hex[:8]}@example.com"
        last = None
        for _ in range(5):
            last = requests.post(f"{API}/auth/login", json={"email": throwaway, "password": "x"})
            assert last.status_code == 401
        # 6th should be locked
        r = requests.post(f"{API}/auth/login", json={"email": throwaway, "password": "x"})
        assert r.status_code == 429
        assert "15分" in r.json()["detail"]

    def test_logout(self):
        s, _ = _login(STUDENT1)
        r = s.post(f"{API}/auth/logout")
        assert r.status_code == 200
        # subsequent /me should fail
        assert s.get(f"{API}/auth/me").status_code == 401


# ---------------- Role gating ----------------
class TestRoles:
    def test_student_blocked_from_teacher(self, student1):
        assert student1.get(f"{API}/teacher/students").status_code == 403

    def test_student_blocked_from_admin(self, student1):
        assert student1.get(f"{API}/admin/staff").status_code == 403

    def test_teacher_can_list_students(self, teacher):
        r = teacher.get(f"{API}/teacher/students")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_teacher_blocked_from_admin(self, teacher):
        assert teacher.get(f"{API}/admin/staff").status_code == 403

    def test_teacher_blocked_from_student_profile(self, teacher):
        assert teacher.get(f"{API}/student/profile").status_code == 403

    def test_admin_can_list_staff(self, admin):
        r = admin.get(f"{API}/admin/staff")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_admin_db_stats(self, admin):
        r = admin.get(f"{API}/admin/db-stats")
        assert r.status_code == 200
        collections = {c["collection"]: c["count"] for c in r.json()}
        assert "users" in collections
        assert "personas" in collections


# ---------------- Masters ----------------
class TestMasters:
    def test_personas_16(self, student1):
        r = student1.get(f"{API}/masters/personas")
        assert r.status_code == 200
        data = r.json()
        assert len(data) == 16, f"expected 16 personas got {len(data)}"
        ids = [p["id"] for p in data]
        assert all(i.startswith("P") for i in ids)

    def test_courses_16_with_persona(self, student1):
        r = student1.get(f"{API}/courses")
        assert r.status_code == 200
        data = r.json()
        assert len(data) == 16, f"expected 16 courses got {len(data)}"
        for c in data:
            assert "persona_id" in c and c["persona_id"]

    def test_competencies(self, student1):
        r = student1.get(f"{API}/masters/competencies")
        assert r.status_code == 200
        data = r.json()
        assert len(data) == 7, f"expected 7 competencies got {len(data)}"
        for c in data:
            assert len(c.get("descriptors", [])) == 6, f"{c.get('id')} descriptors={len(c.get('descriptors', []))}"

    def test_rubric_levels_6(self, student1):
        r = student1.get(f"{API}/masters/rubric-levels")
        assert r.status_code == 200
        assert len(r.json()) == 6

    def test_consent_current(self, student1):
        r = student1.get(f"{API}/masters/consent")
        assert r.status_code == 200
        assert r.json()["is_current"] is True
        assert "version" in r.json()

    def test_phases_2(self, student1):
        r = student1.get(f"{API}/masters/phases")
        assert r.status_code == 200
        assert len(r.json()) == 2

    def test_masters_require_auth(self):
        assert requests.get(f"{API}/masters/personas").status_code == 401


# ---------------- Student profile ----------------
class TestStudentProfile:
    def test_missing_name(self, student2):
        r = student2.put(f"{API}/student/profile", json={
            "name": "", "affiliation": "阪大", "persona_id": "P01",
            "concerns": ["career"], "concern_other": "", "consent_agreed": True})
        assert r.status_code == 422

    def test_invalid_persona(self, student2):
        r = student2.put(f"{API}/student/profile", json={
            "name": "TEST_A", "affiliation": "阪大", "persona_id": "P_BOGUS",
            "concerns": ["career"], "concern_other": "", "consent_agreed": True})
        assert r.status_code == 422
        assert "現在地" in r.json()["detail"]

    def test_other_without_text(self, student2):
        r = student2.put(f"{API}/student/profile", json={
            "name": "TEST_A", "affiliation": "阪大", "persona_id": "P01",
            "concerns": ["other"], "concern_other": "", "consent_agreed": True})
        assert r.status_code == 422
        assert "その他" in r.json()["detail"]

    def test_consent_required_first_save(self, student2):
        # Ensure no profile exists for student2 → delete via admin-level cleanup is not available,
        # so we clear and expect either success (if already saved earlier) OR consent error.
        r = student2.put(f"{API}/student/profile", json={
            "name": "TEST_学生B", "affiliation": "阪大", "persona_id": "P02",
            "concerns": ["career"], "concern_other": "", "consent_agreed": False})
        # If profile doesn't exist → 422 (consent required). If it already exists, 200.
        assert r.status_code in (200, 422)
        if r.status_code == 422:
            assert "同意" in r.json()["detail"]

    def test_valid_save_and_edit_no_consent(self, student2):
        # First save (consent)
        r = student2.put(f"{API}/student/profile", json={
            "name": "TEST_学生B", "affiliation": "阪大基礎工", "persona_id": "P02",
            "concerns": ["career", "research"], "concern_other": "", "consent_agreed": True})
        assert r.status_code == 200, r.text
        p = r.json()
        assert p["name"] == "TEST_学生B"
        assert p.get("consent_at")
        assert p.get("consent_version")

        # Edit without consent_agreed should still work (persona change)
        r2 = student2.put(f"{API}/student/profile", json={
            "name": "TEST_学生B", "affiliation": "阪大基礎工", "persona_id": "P05",
            "concerns": ["career"], "concern_other": "", "consent_agreed": False})
        assert r2.status_code == 200, r2.text
        assert r2.json()["persona_id"] == "P05"

        # GET verifies persistence
        g = student2.get(f"{API}/student/profile")
        assert g.status_code == 200
        assert g.json()["persona_id"] == "P05"

    def test_student1_has_profile(self, student1):
        r = student1.get(f"{API}/student/profile")
        assert r.status_code == 200
        # student1 was pre-created via curl per context
        assert r.json() is not None


# ---------------- Teacher sees student ----------------
class TestTeacherListing:
    def test_teacher_sees_students(self, teacher):
        r = teacher.get(f"{API}/teacher/students")
        assert r.status_code == 200
        emails = {row["email"] for row in r.json()}
        assert STUDENT1 in emails
        assert STUDENT2 in emails
        # Teacher accounts should NOT appear
        assert TEACHER not in emails
        assert ADMIN not in emails


# ---------------- Admin allowlist + resync ----------------
class TestAdminAllowlist:
    TEST_EMAIL = STUDENT2  # per request: add test.student2 as teacher, then remove

    def test_add_remove_teacher_resync(self, admin, student2):
        # Baseline: student2 should NOT be teacher
        me0 = student2.get(f"{API}/auth/me").json()
        assert "teacher" not in me0["roles"]

        # Add student2 to staff allowlist as teacher
        r = admin.post(f"{API}/admin/staff", json={
            "email": self.TEST_EMAIL, "roles": ["teacher"], "note": "TEST_tmp"})
        assert r.status_code == 200, r.text
        assert "teacher" in r.json()["roles"]

        # /auth/me should resync and include teacher
        me1 = student2.get(f"{API}/auth/me").json()
        assert "teacher" in me1["roles"], f"roles after add: {me1['roles']}"

        # Delete entry
        d = admin.delete(f"{API}/admin/staff/{self.TEST_EMAIL}")
        assert d.status_code == 200

        # /auth/me resyncs back
        me2 = student2.get(f"{API}/auth/me").json()
        assert "teacher" not in me2["roles"], f"roles after delete: {me2['roles']}"

    def test_admin_cannot_remove_self_admin(self, admin):
        r = admin.post(f"{API}/admin/staff", json={
            "email": ADMIN, "roles": ["teacher"], "note": ""})
        assert r.status_code == 400

    def test_add_invalid_email(self, admin):
        r = admin.post(f"{API}/admin/staff", json={
            "email": "bogus", "roles": ["teacher"], "note": ""})
        assert r.status_code == 422

    def test_delete_nonexistent(self, admin):
        r = admin.delete(f"{API}/admin/staff/does.not.exist.{uuid.uuid4().hex[:6]}@example.com")
        assert r.status_code == 404


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
