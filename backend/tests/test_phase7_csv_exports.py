"""Phase 7: CSV exports flattening for self_assessments & teacher_assessments."""
import csv
import io
import os
import pytest
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
ADMIN = {"email": "test.admin@example.com", "password": "IAcademy-Test-2026"}


@pytest.fixture(scope="module")
def admin_session():
    s = requests.Session()
    r = s.post(f"{BASE}/api/auth/login", json=ADMIN, timeout=20)
    assert r.status_code == 200, r.text
    return s


def _parse_csv(text):
    # Strip BOM
    if text.startswith("\ufeff"):
        text = text[1:]
    return list(csv.reader(io.StringIO(text)))


def test_exports_list(admin_session):
    r = admin_session.get(f"{BASE}/api/admin/exports", timeout=15)
    assert r.status_code == 200
    names = {e["name"] for e in r.json()}
    assert "self_assessments" in names
    assert "teacher_assessments" in names


def test_self_assessments_csv_flattened(admin_session):
    r = admin_session.get(f"{BASE}/api/admin/exports/self_assessments.csv", timeout=20)
    assert r.status_code == 200
    assert "text/csv" in r.headers.get("content-type", "")
    rows = _parse_csv(r.text)
    assert len(rows) >= 1
    header = rows[0]
    # Required leading columns
    assert header[0] == "学生名"
    assert header[1] == "実施回"
    assert "id" in header and "user_id" in header and "created_at" in header
    assert "answers" not in header  # must be flattened out
    # At least one competency name column present
    comp_cols = [c for c in header if c not in {"学生名", "実施回", "id", "user_id", "created_at", "updated_at"}]
    assert len(comp_cols) >= 1
    # If data rows exist, check a competency cell matches pattern "N. 名前" or empty
    if len(rows) > 1:
        # find any competency column value matching pattern
        import re
        pat = re.compile(r"^\d+\. .+")
        matched = False
        for drow in rows[1:]:
            for i, h in enumerate(header):
                if h in {"学生名", "実施回", "id", "user_id", "created_at", "updated_at"}:
                    continue
                if i < len(drow) and drow[i] and pat.match(drow[i]):
                    matched = True
                    break
            if matched:
                break
        assert matched, "No competency cell matched 'N. name' pattern"


def test_teacher_assessments_csv_flattened(admin_session):
    r = admin_session.get(f"{BASE}/api/admin/exports/teacher_assessments.csv", timeout=20)
    assert r.status_code == 200
    rows = _parse_csv(r.text)
    assert len(rows) >= 1
    header = rows[0]
    assert header[0] == "学生名"
    assert "answers" not in header
    # teacher does not have 実施回 per spec
    assert "実施回" not in header
    assert "student_id" in header


def test_other_export_unchanged(admin_session):
    # pick users export - should NOT be flattened and should keep answers absent (users doesn't have answers)
    r = admin_session.get(f"{BASE}/api/admin/exports/users.csv", timeout=20)
    assert r.status_code == 200
    rows = _parse_csv(r.text)
    assert "学生名" not in rows[0]  # not flattened


def test_sequence_number_increments(admin_session):
    # verify 実施回 increments per user
    r = admin_session.get(f"{BASE}/api/admin/exports/self_assessments.csv", timeout=20)
    rows = _parse_csv(r.text)
    header = rows[0]
    uid_i = header.index("user_id")
    seq_i = header.index("実施回")
    counts = {}
    for drow in rows[1:]:
        uid = drow[uid_i]
        seq = int(drow[seq_i])
        counts.setdefault(uid, []).append(seq)
    for uid, seqs in counts.items():
        assert seqs == list(range(1, len(seqs) + 1)), f"user {uid} seqs not monotonic: {seqs}"


def test_non_admin_forbidden():
    s = requests.Session()
    r = s.post(f"{BASE}/api/auth/login", json={"email": "test.teacher@example.com", "password": "IAcademy-Test-2026"}, timeout=15)
    assert r.status_code == 200
    r2 = s.get(f"{BASE}/api/admin/exports/self_assessments.csv", timeout=15)
    assert r2.status_code in (401, 403)
