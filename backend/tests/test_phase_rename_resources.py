"""Phase: terminology rename (student→member, teacher→mentor) + resources CRUD."""
import os
from datetime import date, timedelta

import pytest
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
PWD = "IAcademy-Test-2026"
EMAILS = {
    "member": "test.student1@example.com",
    "member2": "test.student2@example.com",
    "mentor": "test.teacher@example.com",
    "admin": "test.admin@example.com",
}


def _login(email: str) -> requests.Session:
    s = requests.Session()
    r = s.post(f"{BASE}/api/auth/login", json={"email": email, "password": PWD}, timeout=30)
    assert r.status_code == 200, f"login {email}: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="module")
def member():
    return _login(EMAILS["member"])


@pytest.fixture(scope="module")
def mentor():
    return _login(EMAILS["mentor"])


@pytest.fixture(scope="module")
def admin():
    return _login(EMAILS["admin"])


# -------- Terminology rename ---------
class TestRename:
    def test_auth_me_roles_and_member_name(self, member):
        r = member.get(f"{BASE}/api/auth/me")
        assert r.status_code == 200
        d = r.json()
        assert "member_name" in d
        assert "student_name" not in d
        for role in d.get("roles", []):
            assert role in {"member", "mentor", "admin", "startup"}

    def test_mentor_me_roles(self, mentor):
        d = mentor.get(f"{BASE}/api/auth/me").json()
        assert "mentor" in d.get("roles", [])
        assert "teacher" not in d.get("roles", [])

    def test_old_student_paths_404(self, member):
        for p in ["/api/student/profile", "/api/student/courses", "/api/student/entries"]:
            assert member.get(f"{BASE}{p}").status_code == 404, p

    def test_old_teacher_paths_404(self, mentor):
        for p in ["/api/teacher/students", "/api/teacher/reflections"]:
            assert mentor.get(f"{BASE}{p}").status_code == 404, p

    def test_new_member_paths_ok(self, member):
        assert member.get(f"{BASE}/api/member/profile").status_code == 200
        assert member.get(f"{BASE}/api/member/courses").status_code == 200

    def test_new_mentor_paths_ok(self, mentor):
        assert mentor.get(f"{BASE}/api/mentor/members").status_code == 200

    def test_start_member_endpoint_exists(self, member):
        # start-member is called by onboarding; should not 404
        r = member.post(f"{BASE}/api/auth/start-member")
        assert r.status_code != 404


# -------- Admin staff role whitelist --------
class TestAdminStaff:
    def test_reject_old_teacher_role(self, admin):
        r = admin.post(f"{BASE}/api/admin/staff",
                       json={"email": "TEST_reject@example.com", "roles": ["teacher"]})
        assert r.status_code == 422, r.text

    def test_accept_mentor_role(self, admin):
        email = "test_rename_mentor@example.com"
        r = admin.post(f"{BASE}/api/admin/staff",
                       json={"email": email, "roles": ["mentor"]})
        assert r.status_code in (200, 201), r.text
        # cleanup
        admin.delete(f"{BASE}/api/admin/staff/{email}")


# -------- Resources public API --------
class TestResourcesPublic:
    def test_list_requires_auth(self):
        assert requests.get(f"{BASE}/api/resources").status_code == 401

    def test_list_published_only(self, member):
        r = member.get(f"{BASE}/api/resources")
        assert r.status_code == 200
        for row in r.json():
            assert row.get("status") == "published"
            assert "kind_label" in row
            assert "is_closed" in row

    def test_invalid_kind_422(self, member):
        assert member.get(f"{BASE}/api/resources?kind=bogus").status_code == 422

    def test_sort_deadline_order(self, member):
        rows = member.get(f"{BASE}/api/resources?sort=deadline").json()
        # open-with-deadline, then no-deadline, then closed
        state = 0
        for r in rows:
            s = 2 if r["is_closed"] else (1 if r.get("deadline") is None else 0)
            assert s >= state, f"ordering violated at row {r}"
            state = s


# -------- Resources Manage API --------
class TestResourcesManage:
    created_ids: list[str] = []

    def _payload(self, **overrides) -> dict:
        future = (date.today() + timedelta(days=30)).isoformat()
        base = {
            "kind": "event", "title": "TEST_resource_rename", "url": "https://example.com/x",
            "organizer": "TEST_org", "summary": "TEST summary", "target": "members",
            "deadline": future, "status": "published",
        }
        base.update(overrides)
        return base

    def test_members_forbidden_from_manage_list(self, member):
        assert member.get(f"{BASE}/api/mentor/resources").status_code == 403

    def test_mentor_create(self, mentor):
        r = mentor.post(f"{BASE}/api/mentor/resources", json=self._payload())
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["id"].startswith("res")
        assert d["kind_label"] == "イベント"
        assert d["is_closed"] is False
        TestResourcesManage.created_ids.append(d["id"])

    def test_mentor_list_includes_hidden(self, mentor):
        # hidden one
        p = self._payload(status="hidden", title="TEST_hidden_rename")
        rid = mentor.post(f"{BASE}/api/mentor/resources", json=p).json()["id"]
        TestResourcesManage.created_ids.append(rid)
        rows = mentor.get(f"{BASE}/api/mentor/resources").json()
        assert any(r["id"] == rid and r["status"] == "hidden" for r in rows)
        # not visible to member
        pub_ids = {r["id"] for r in requests.Session().get.__self__ and []}  # noop
        # member cannot see hidden
        rows_mem = _login(EMAILS["member"]).get(f"{BASE}/api/resources").json()
        assert rid not in {r["id"] for r in rows_mem}

    def test_invalid_url_rejected(self, mentor):
        r = mentor.post(f"{BASE}/api/mentor/resources", json=self._payload(url="ftp://x"))
        assert r.status_code == 422

    def test_invalid_deadline_rejected(self, mentor):
        r = mentor.post(f"{BASE}/api/mentor/resources", json=self._payload(deadline="2026/01/01"))
        assert r.status_code == 422

    def test_update(self, mentor):
        rid = TestResourcesManage.created_ids[0]
        p = self._payload(title="TEST_updated_title")
        r = mentor.put(f"{BASE}/api/mentor/resources/{rid}", json=p)
        assert r.status_code == 200
        assert r.json()["title"] == "TEST_updated_title"

    def test_patch_status(self, mentor):
        rid = TestResourcesManage.created_ids[0]
        r = mentor.patch(f"{BASE}/api/mentor/resources/{rid}/status", json={"status": "hidden"})
        assert r.status_code == 200
        r = mentor.patch(f"{BASE}/api/mentor/resources/{rid}/status", json={"status": "published"})
        assert r.status_code == 200

    def test_mentor_cannot_delete(self, mentor):
        rid = TestResourcesManage.created_ids[0]
        assert mentor.delete(f"{BASE}/api/admin/resources/{rid}").status_code == 403

    def test_past_deadline_shows_closed(self, mentor, member):
        past = (date.today() - timedelta(days=5)).isoformat()
        rid = mentor.post(f"{BASE}/api/mentor/resources",
                          json=self._payload(deadline=past, title="TEST_past")).json()["id"]
        TestResourcesManage.created_ids.append(rid)
        rows = member.get(f"{BASE}/api/resources").json()
        row = next((r for r in rows if r["id"] == rid), None)
        assert row and row["is_closed"] is True

    def test_zz_admin_delete_cleanup(self, admin):
        for rid in TestResourcesManage.created_ids:
            r = admin.delete(f"{BASE}/api/admin/resources/{rid}")
            assert r.status_code in (200, 404), f"{rid}: {r.text}"
