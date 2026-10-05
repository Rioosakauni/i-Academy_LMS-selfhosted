"""Phase 5 admin backend tests.
Covers:
- Teacher reflections CSV あなたの考え column
- Admin courses CRUD + validation
- Course materials (link + file + download + soft delete)
- Masters: personas / competencies(6 descriptors)/rubric-levels
- AI prompt + history
- Admin exports list + CSV
- Test-data purge preview + purge (dummy user)
- Permission matrix (anon / student / teacher / admin)
"""
import io
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://lms-i-academy.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
PWD = "IAcademy-Test-2026"
S1 = "test.student1@example.com"
S2 = "test.student2@example.com"
TEACH = "test.teacher@example.com"
ADMIN = "test.admin@example.com"


def _login(email):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": PWD})
    assert r.status_code == 200, f"login {email}: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="module")
def student1(): return _login(S1)
@pytest.fixture(scope="module")
def student2(): return _login(S2)
@pytest.fixture(scope="module")
def teacher(): return _login(TEACH)
@pytest.fixture(scope="module")
def admin(): return _login(ADMIN)


# ---------------- (a) CSV あなたの考え ----------------
class TestReflectionsThoughtsCSV:
    def test_csv_contains_thought_from_entry(self, student2, teacher):
        # ensure a profile exists for student2 (required to login flow earlier phases)
        marker = f"TEST_考え_{uuid.uuid4().hex[:6]}"
        # Save an entry on course-05 q-05-1
        r = student2.post(f"{API}/student/courses/course-05/entries",
                          json={"question_id": "q-05-1", "text": marker})
        assert r.status_code == 200, r.text
        # Then a reflection
        r = student2.post(f"{API}/student/courses/course-05/reflections",
                          json={"summary": f"TEST_phase5_summary_{uuid.uuid4().hex[:6]}", "level": 50, "rating": 4})
        assert r.status_code == 200, r.text

        r = teacher.get(f"{API}/teacher/reflections.csv?course_id=course-05")
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("text/csv")
        text = r.content.decode("utf-8-sig")
        assert "あなたの考え" in text.splitlines()[0]
        # find the latest row containing marker
        assert marker in text, "expected marker in CSV あなたの考え column"
        # Format should include 【問い】
        assert "【問い】" in text

    def test_csv_empty_when_no_prior_entry(self, student1, teacher):
        # student1 — course-04 unlikely to have prior entries in this test; create a reflection with NO entries beforehand
        # Use a course where s1 has no entries. We check an alternate approach: create reflection on course-04 (no entry)
        # First confirm no entries exist for user on course-04
        r = student1.get(f"{API}/student/courses/course-04")
        assert r.status_code == 200
        entries = r.json().get("entries") or {}
        if entries:
            pytest.skip("student1 already has entries on course-04 — cannot test empty case cleanly")
        marker = f"TEST_no_thought_{uuid.uuid4().hex[:6]}"
        r = student1.post(f"{API}/student/courses/course-04/reflections",
                          json={"summary": marker, "level": 30, "rating": 3})
        assert r.status_code == 200
        r = teacher.get(f"{API}/teacher/reflections.csv?course_id=course-04")
        assert r.status_code == 200
        text = r.content.decode("utf-8-sig")
        # Find the row with our marker
        for line in text.splitlines():
            if marker in line:
                # last column should be empty (trailing "," or ",\r")
                assert line.rstrip("\r").endswith(",") or line.rstrip("\r").endswith(',""'), f"expected empty final col: {line!r}"
                return
        pytest.fail("marker row not found in CSV")


# ---------------- (b) Admin courses API ----------------
class TestAdminCourses:
    def test_list_includes_ai_prompt(self, admin):
        r = admin.get(f"{API}/admin/courses")
        assert r.status_code == 200
        cs = r.json()
        assert any(c["id"] == "course-05" for c in cs)
        assert all("ai_prompt" in c for c in cs)

    def test_update_course05_and_student_sees_changes(self, admin, student2):
        payload = {
            "title": "自分にとっての社会課題とは？",
            "academic_title": "自分で社会課題を定義",
            "phase": "pre", "persona_id": "P05",
            "context": "TEST_context_phase5",
            "keywords": ["社会課題"],
            "questions": [
                {"id": "q-05-1", "text": "自分にとっての社会課題とは？"},
                {"text": "TEST_phase5_question_2"},
            ],
            "video_urls": ["https://www.youtube.com/watch?v=TEST"],
            "workshop_url": "https://forms.gle/TESTworkshop",
            "consult_form_url": "", "competency_ids": [],
            "ai_prompt": "TEST_prompt", "active": True,
        }
        r = admin.put(f"{API}/admin/courses/course-05", json=payload)
        assert r.status_code == 200, r.text
        doc = r.json()
        assert doc["context"] == "TEST_context_phase5"
        assert len(doc["questions"]) == 2

        r = student2.get(f"{API}/student/courses/course-05")
        assert r.status_code == 200
        d = r.json()
        assert d["course"]["context"] == "TEST_context_phase5"
        assert len(d["course"]["questions"]) == 2
        assert d["course"]["video_urls"] == ["https://www.youtube.com/watch?v=TEST"]
        assert d["course"]["workshop_url"] == "https://forms.gle/TESTworkshop"
        assert "ai_prompt" not in d["course"], "ai_prompt must not leak to student"

    def test_invalid_url_422(self, admin):
        bad = {
            "title": "x", "persona_id": "P05", "questions": [{"text": "q"}],
            "video_urls": ["youtube.com/invalid"], "workshop_url": "", "consult_form_url": "",
            "competency_ids": [], "ai_prompt": "", "active": True,
        }
        r = admin.put(f"{API}/admin/courses/course-05", json=bad)
        assert r.status_code == 422

    def test_invalid_persona_422(self, admin):
        bad = {"title": "x", "persona_id": "P_NOPE", "questions": [{"text": "q"}],
               "video_urls": [], "workshop_url": "", "consult_form_url": "",
               "competency_ids": [], "ai_prompt": "", "active": True}
        r = admin.put(f"{API}/admin/courses/course-05", json=bad)
        assert r.status_code == 422

    def test_zz_restore_course05(self, admin):
        payload = {
            "title": "自分にとっての社会課題とは？",
            "academic_title": "自分で社会課題を定義",
            "phase": "pre", "persona_id": "P05",
            "context": "", "keywords": ["社会課題"],
            "questions": [{"id": "q-05-1", "text": "自分にとっての社会課題とは？"}],
            "video_urls": [], "workshop_url": "", "consult_form_url": "",
            "competency_ids": [], "ai_prompt": "", "active": True,
        }
        r = admin.put(f"{API}/admin/courses/course-05", json=payload)
        assert r.status_code == 200


class TestAdminCourseCreateHidden:
    created_id = None

    def test_create_then_deactivate_hides_from_student(self, admin, student1):
        payload = {
            "title": f"TEST_phase5_{uuid.uuid4().hex[:6]}",
            "academic_title": "", "phase": "pre", "persona_id": "P01",
            "context": "", "keywords": [], "questions": [{"text": "q"}],
            "video_urls": [], "workshop_url": "", "consult_form_url": "",
            "competency_ids": [], "ai_prompt": "", "active": True,
        }
        r = admin.post(f"{API}/admin/courses", json=payload)
        assert r.status_code == 200, r.text
        cid = r.json()["id"]
        TestAdminCourseCreateHidden.created_id = cid

        # visible to student
        r2 = student1.get(f"{API}/student/courses")
        assert any(c["id"] == cid for c in r2.json()["courses"])
        # deactivate
        payload["active"] = False
        r = admin.put(f"{API}/admin/courses/{cid}", json=payload)
        assert r.status_code == 200
        r2 = student1.get(f"{API}/student/courses")
        assert not any(c["id"] == cid for c in r2.json()["courses"])

    def test_zz_cleanup(self, admin):
        if TestAdminCourseCreateHidden.created_id:
            # No admin delete API — cleanup via direct DB call executed in a separate step by test runner
            # We rely on a tiny endpoint-less cleanup via mongosh in finish step. Here we just note it.
            pass


# ---------------- (d) Materials ----------------
class TestMaterials:
    link_id = None
    file_id = None

    def test_create_link(self, admin):
        r = admin.post(f"{API}/admin/courses/course-05/materials",
                       json={"title": "TEST_phase5_link", "url": "https://example.com/doc"})
        assert r.status_code == 200, r.text
        TestMaterials.link_id = r.json()["id"]

    def test_bad_url_422(self, admin):
        r = admin.post(f"{API}/admin/courses/course-05/materials",
                       json={"title": "x", "url": "no-scheme"})
        assert r.status_code == 422

    def test_upload_file(self, admin):
        files = {"file": ("test.txt", b"hello phase5", "text/plain")}
        data = {"title": "TEST_phase5_file"}
        r = admin.post(f"{API}/admin/courses/course-05/materials/upload", files=files, data=data)
        assert r.status_code == 200, r.text
        j = r.json()
        TestMaterials.file_id = j["id"]
        assert j["kind"] == "file"
        assert "storage_path" not in j

    def test_list_includes_both(self, admin):
        r = admin.get(f"{API}/admin/courses/course-05/materials")
        assert r.status_code == 200
        ids = {m["id"] for m in r.json()}
        assert TestMaterials.link_id in ids
        assert TestMaterials.file_id in ids

    def test_student_sees_both(self, student2):
        r = student2.get(f"{API}/student/courses/course-05")
        assert r.status_code == 200
        mats = r.json()["materials"]
        ids = {m["id"] for m in mats}
        assert TestMaterials.link_id in ids
        assert TestMaterials.file_id in ids
        for m in mats:
            assert "storage_path" not in m

    def test_student_download_file(self, student2):
        r = student2.get(f"{API}/materials/{TestMaterials.file_id}/file")
        assert r.status_code == 200
        assert r.content == b"hello phase5"

    def test_anonymous_cannot_download(self):
        r = requests.get(f"{API}/materials/{TestMaterials.file_id}/file")
        assert r.status_code == 401

    def test_delete_hides_from_student(self, admin, student2):
        r = admin.delete(f"{API}/admin/materials/{TestMaterials.link_id}")
        assert r.status_code == 200
        r = admin.delete(f"{API}/admin/materials/{TestMaterials.file_id}")
        assert r.status_code == 200
        r = student2.get(f"{API}/student/courses/course-05")
        ids = {m["id"] for m in r.json()["materials"]}
        assert TestMaterials.link_id not in ids
        assert TestMaterials.file_id not in ids


# ---------------- (e) Masters ----------------
class TestMasters:
    def test_persona_update_and_restore(self, admin):
        orig = next(p for p in admin.get(f"{API}/admin/personas").json() if p["id"] == "P16")
        new_desc = f"TEST_phase5_desc_{uuid.uuid4().hex[:4]}"
        r = admin.put(f"{API}/admin/personas/P16",
                      json={"text": orig["text"], "description": new_desc, "phase": orig.get("phase", "main"),
                            "active": orig.get("active", True)})
        assert r.status_code == 200
        assert r.json()["description"] == new_desc
        # restore
        r = admin.put(f"{API}/admin/personas/P16",
                      json={"text": orig["text"], "description": orig.get("description", ""),
                            "phase": orig.get("phase", "main"), "active": orig.get("active", True)})
        assert r.status_code == 200

    def test_competency_requires_6(self, admin):
        orig = next(c for c in admin.get(f"{API}/admin/competencies").json() if c["id"] == "comp-1")
        descs = [d["text"] for d in orig["descriptors"]]
        # 5 → 422
        r = admin.put(f"{API}/admin/competencies/comp-1",
                      json={"name": orig["name"], "descriptors": descs[:5], "active": True})
        assert r.status_code == 422
        # 6 modified
        new = descs.copy()
        new[0] = "TEST_phase5_desc1"
        r = admin.put(f"{API}/admin/competencies/comp-1",
                      json={"name": orig["name"], "descriptors": new, "active": True})
        assert r.status_code == 200
        assert r.json()["descriptors"][0]["text"] == "TEST_phase5_desc1"
        # restore
        r = admin.put(f"{API}/admin/competencies/comp-1",
                      json={"name": orig["name"], "descriptors": descs, "active": True})
        assert r.status_code == 200

    def test_rubric_level_update_restore(self, admin):
        r = admin.put(f"{API}/admin/rubric-levels/L1", json={"name": "TEST_認識"})
        assert r.status_code == 200
        assert r.json()["name"] == "TEST_認識"
        r = admin.put(f"{API}/admin/rubric-levels/L1", json={"name": "認識"})
        assert r.status_code == 200


# ---------------- (f) AI prompt ----------------
class TestAIPrompt:
    def test_get_put_history(self, admin):
        orig = admin.get(f"{API}/admin/ai-prompt").json()
        orig_text = orig["system_prompt"]
        new_text = f"TEST_phase5_prompt_{uuid.uuid4().hex[:6]}\n" + orig_text
        r = admin.put(f"{API}/admin/ai-prompt", json={"system_prompt": new_text})
        assert r.status_code == 200
        assert r.json()["system_prompt"] == new_text
        # restore
        r = admin.put(f"{API}/admin/ai-prompt", json={"system_prompt": orig_text})
        assert r.status_code == 200
        assert r.json()["system_prompt"] == orig_text


# ---------------- (g) Exports ----------------
class TestExports:
    def test_lists_13(self, admin):
        r = admin.get(f"{API}/admin/exports")
        assert r.status_code == 200
        items = r.json()
        assert len(items) == 13
        names = {i["name"] for i in items}
        assert "users" in names and "reflections" in names and "teacher_assessments" in names

    def test_csv_has_bom(self, admin):
        r = admin.get(f"{API}/admin/exports/reflections.csv")
        assert r.status_code == 200
        assert r.content.startswith(b"\xef\xbb\xbf")
        assert r.headers["content-type"].startswith("text/csv")

    def test_users_csv_no_password_hash(self, admin):
        r = admin.get(f"{API}/admin/exports/users.csv")
        assert r.status_code == 200
        text = r.content.decode("utf-8-sig")
        header = text.splitlines()[0]
        assert "password_hash" not in header
        assert "password_hash" not in text

    def test_invalid_name_404(self, admin):
        r = admin.get(f"{API}/admin/exports/nope.csv")
        assert r.status_code == 404


# ---------------- (h) Purge preview + purge ----------------
class TestPurge:
    dummy_id = f"user_TESTPURGE_{uuid.uuid4().hex[:6]}"
    dummy_name = f"TEST_ddd_{uuid.uuid4().hex[:6]}"

    def test_setup_dummy(self):
        """Seed a dummy user via a tiny inline script using motor directly."""
        import subprocess
        script = f'''
import asyncio, os
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from motor.motor_asyncio import AsyncIOMotorClient
from datetime import datetime, timezone
async def main():
    c = AsyncIOMotorClient(os.environ["MONGO_URL"]); db = c[os.environ["DB_NAME"]]
    ts = datetime.now(timezone.utc)
    await db.users.insert_one({{"id":"{self.dummy_id}","email":"purge.dummy.{self.dummy_id}@example.com","roles":["student"],"is_test":False,"created_at":ts,"updated_at":ts}})
    await db.student_profiles.insert_one({{"id":"prof_{self.dummy_id}","user_id":"{self.dummy_id}","name":"{self.dummy_name}","created_at":ts,"updated_at":ts}})
    await db.reflections.insert_one({{"id":"refl_{self.dummy_id}","user_id":"{self.dummy_id}","course_id":"course-01","summary":"x","level":30,"level_label":"初歩","created_at":ts,"updated_at":ts}})
asyncio.run(main())
'''
        r = subprocess.run(["python", "-c", script], capture_output=True, text=True, cwd="/app/backend")
        assert r.returncode == 0, r.stderr

    def test_preview_lists_dummy(self, admin):
        r = admin.post(f"{API}/admin/test-data/preview", json={"names": [self.dummy_name]})
        assert r.status_code == 200
        ids = {u["id"] for u in r.json()}
        assert self.dummy_id in ids

    def test_preview_include_test_accounts_only(self, admin):
        """SAFE: preview only — never purge test accounts."""
        r = admin.post(f"{API}/admin/test-data/preview", json={"names": [], "include_test_accounts": True})
        assert r.status_code == 200
        emails = {u["email"] for u in r.json()}
        # admin's own email should be excluded (protected)
        assert ADMIN not in emails

    def test_purge_dummy(self, admin):
        r = admin.post(f"{API}/admin/test-data/purge", json={"names": [self.dummy_name]})
        assert r.status_code == 200
        j = r.json()
        assert j["users"] == 1
        assert j["deleted"]["users"] == 1
        # Confirm absent in preview
        r = admin.post(f"{API}/admin/test-data/preview", json={"names": [self.dummy_name]})
        assert r.json() == []

    def test_purge_empty_422(self, admin):
        r = admin.post(f"{API}/admin/test-data/purge", json={"names": [f"TEST_nope_{uuid.uuid4().hex[:4]}"]})
        assert r.status_code == 422


# ---------------- (i) Permission matrix ----------------
PATHS_STUDENT_GET = ["/student/profile", "/student/courses", "/student/deliverables"]
PATHS_TEACHER_GET = ["/teacher/students", "/teacher/reflections", "/teacher/ratings"]
PATHS_ADMIN_GET = ["/admin/courses", "/admin/personas", "/admin/competencies",
                   "/admin/exports", "/admin/staff", "/admin/ai-prompt"]


class TestPermissionMatrix:
    def test_anon_denied(self):
        for p in PATHS_STUDENT_GET + PATHS_TEACHER_GET + PATHS_ADMIN_GET + ["/forum/posts"]:
            r = requests.get(f"{API}{p}")
            assert r.status_code == 401, f"{p} expected 401 got {r.status_code}"

    def test_student_access(self, student2):
        for p in PATHS_STUDENT_GET + ["/forum/posts", "/events"]:
            r = student2.get(f"{API}{p}")
            assert r.status_code == 200, f"{p}: {r.status_code}"
        for p in PATHS_TEACHER_GET + PATHS_ADMIN_GET:
            r = student2.get(f"{API}{p}")
            assert r.status_code == 403, f"{p}: expected 403 got {r.status_code}"
        # admin test-data endpoints
        r = student2.post(f"{API}/admin/test-data/preview", json={"names": ["x"]})
        assert r.status_code == 403

    def test_teacher_access(self, teacher, student1):
        for p in PATHS_TEACHER_GET + ["/forum/posts", "/events"]:
            r = teacher.get(f"{API}{p}")
            assert r.status_code == 200
        for p in PATHS_ADMIN_GET:
            r = teacher.get(f"{API}{p}")
            assert r.status_code == 403
        # Note: test.teacher also carries 'student' role from seed, so /student/* returns 200.

    def test_admin_access(self, admin):
        for p in PATHS_TEACHER_GET + PATHS_ADMIN_GET + ["/forum/posts", "/events"]:
            r = admin.get(f"{API}{p}")
            assert r.status_code == 200

    def test_student_cannot_read_other_student(self, student1, student2):
        # /teacher/students/{id} is teacher-only; student1 should get 403 regardless of target id
        me = student1.get(f"{API}/auth/me").json()
        other = student2.get(f"{API}/auth/me").json()
        r = student1.get(f"{API}/teacher/students/{other['id']}")
        assert r.status_code == 403

    def test_teacher_assessments_not_in_student_response(self, student2):
        r = student2.get(f"{API}/student/deliverables")
        assert r.status_code == 200
        text = r.text
        assert "teacher_assessment" not in text
        r = student2.get(f"{API}/auth/me")
        assert "teacher_assessment" not in r.text


# ---------------- (j) Events CRUD ----------------
class TestEvents:
    eid = None

    def test_create_event(self, admin):
        r = admin.post(f"{API}/admin/events", json={
            "kind": "event", "title": f"TEST_phase5_evt_{uuid.uuid4().hex[:4]}",
            "url": "https://example.com/evt", "description": ""})
        assert r.status_code == 200
        TestEvents.eid = r.json()["id"]

    def test_bad_url_422(self, admin):
        r = admin.post(f"{API}/admin/events", json={
            "kind": "event", "title": "x", "url": "no-scheme", "description": ""})
        assert r.status_code == 422

    def test_student_sees_event(self, student1):
        r = student1.get(f"{API}/events")
        assert r.status_code == 200
        assert any(e["id"] == TestEvents.eid for e in r.json())

    def test_student_cannot_create(self, student1):
        r = student1.post(f"{API}/admin/events", json={
            "kind": "event", "title": "nope", "url": "https://x.com"})
        assert r.status_code == 403

    def test_delete_event(self, admin):
        r = admin.delete(f"{API}/admin/events/{TestEvents.eid}")
        assert r.status_code == 200
        r = admin.delete(f"{API}/admin/events/{TestEvents.eid}")
        assert r.status_code == 404
