import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.config import settings
from app.services.memory_service import memory_service

client = TestClient(app)

SID = "security_test_session_victim"

# Every session management route, under both the /api prefix and the bare path.
SESSION_ROUTES = [
    ("get", "/chat/sessions"),
    ("get", "/chats"),
    ("get", "/travel/chats"),
    ("get", "/chat/sessions/search?q=secret"),
    ("get", f"/chat/sessions/{SID}"),
    ("get", f"/chats/{SID}"),
    ("get", f"/travel/chats/{SID}"),
    ("patch", f"/chat/sessions/{SID}"),
    ("patch", f"/chats/{SID}"),
    ("put", f"/chat/sessions/{SID}/title"),
    ("post", "/chats"),
    ("post", "/travel/chats"),
    ("post", f"/chats/{SID}/messages"),
    ("post", f"/travel/chats/{SID}/messages"),
    ("delete", "/chat/sessions"),
    ("delete", "/chat/sessions/all"),
    ("delete", "/chats"),
    ("delete", f"/chat/sessions/{SID}"),
    ("delete", f"/chats/{SID}"),
]
ALL_PATHS = [(m, p) for m, p in SESSION_ROUTES] + [(m, "/api" + p) for m, p in SESSION_ROUTES]

BODIES = {"patch": {"title": "hijacked"}, "put": {"title": "hijacked"}, "post": {"message": "hi"}}


def _call(method, path, headers=None):
    kwargs = {"headers": headers or {}}
    if method in BODIES:
        kwargs["json"] = BODIES[method]
    return getattr(client, method)(path, **kwargs)


@pytest.fixture
def victim_session():
    memory_service.add_message(SID, "user", "my secret passport number is X1234567")
    yield
    memory_service.delete_session(SID)


@pytest.mark.parametrize("method,path", ALL_PATHS)
def test_session_routes_disabled_without_configured_key(monkeypatch, victim_session, method, path):
    monkeypatch.setattr(settings, "INTERNAL_API_KEY", "")
    res = _call(method, path, {"X-Internal-Api-Key": "anything"})
    assert res.status_code == 403
    assert "X1234567" not in res.text


@pytest.mark.parametrize("method,path", ALL_PATHS)
def test_session_routes_reject_missing_or_wrong_key(monkeypatch, victim_session, method, path):
    monkeypatch.setattr(settings, "INTERNAL_API_KEY", "real-key")
    assert _call(method, path).status_code == 401
    assert _call(method, path, {"X-Internal-Api-Key": "wrong-key"}).status_code == 401
    # Nothing was read, renamed or deleted
    assert any("X1234567" in m["content"] for m in memory_service.get_history(SID))


def test_session_routes_work_with_correct_key(monkeypatch, victim_session):
    monkeypatch.setattr(settings, "INTERNAL_API_KEY", "real-key")
    res = client.get(f"/api/chat/sessions/{SID}", headers={"X-Internal-Api-Key": "real-key"})
    assert res.status_code == 200
    assert any("X1234567" in m["content"] for m in res.json()["data"]["messages"])


def test_public_suggestion_routes_stay_open(monkeypatch):
    monkeypatch.setattr(settings, "INTERNAL_API_KEY", "real-key")
    assert client.get("/api/chat/suggestions").status_code == 200
    assert client.get(f"/api/chats/{SID}/suggestions").status_code == 200


def test_generated_session_ids_are_unguessable():
    sid = memory_service.get_or_create_session_id(None)
    assert sid.startswith("session_")
    assert len(sid) == len("session_") + 32
    assert sid != memory_service.get_or_create_session_id(None)


@pytest.mark.parametrize("legacy_id", ["user_5_20261206", "#user_12_20250101", "session_a1b2c3d4"])
def test_legacy_guessable_session_ids_are_never_reused(legacy_id):
    from app.services.memory_service import is_legacy_session_id
    assert is_legacy_session_id(legacy_id)
    new_id = memory_service.get_or_create_session_id(legacy_id)
    assert new_id != legacy_id.lstrip("#")
    assert len(new_id) == len("session_") + 32


@pytest.mark.parametrize("ok_id", [
    "session_" + "a" * 32,
    "user_5_" + "Ab3" * 10 + "xy",
    "guest_" + "Z" * 32,
    "test_super_ai_session_123",
])
def test_random_session_ids_are_kept(ok_id):
    assert memory_service.get_or_create_session_id(ok_id) == ok_id


def test_purge_script_removes_only_legacy_sessions(tmp_path):
    import json, sqlite3, subprocess, sys, os
    db = tmp_path / "conversations.db"
    conn = sqlite3.connect(db)
    conn.execute("CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT, role TEXT, content TEXT, metadata TEXT, created_at TIMESTAMP)")
    conn.execute("CREATE TABLE sessions (session_id TEXT PRIMARY KEY, title TEXT, updated_at TIMESTAMP)")
    keep = "session_" + "f" * 32
    legacy = ["user_5_20261206", "session_deadbeef"]
    for sid in legacy + [keep]:
        conn.execute("INSERT INTO messages (session_id, role, content) VALUES (?, 'user', 'secret')", (sid,))
        conn.execute("INSERT INTO sessions (session_id) VALUES (?)", (sid,))
    conn.commit()
    conn.close()
    (tmp_path / "chat_history.json").write_text(json.dumps([{"session_id": s} for s in legacy + [keep]]))

    script = os.path.join(os.path.dirname(__file__), "..", "scripts", "purge_legacy_sessions.py")
    run = lambda *a: subprocess.run([sys.executable, script, "--db", str(db), *a], capture_output=True, text=True, check=True)

    dry = run()
    assert "Legacy sessions found: 2" in dry.stdout
    conn = sqlite3.connect(db)
    assert conn.execute("SELECT COUNT(*) FROM messages").fetchone()[0] == 3  # dry run deletes nothing
    conn.close()

    run("--apply")
    conn = sqlite3.connect(db)
    assert [r[0] for r in conn.execute("SELECT session_id FROM messages")] == [keep]
    assert [r[0] for r in conn.execute("SELECT session_id FROM sessions")] == [keep]
    conn.close()
    assert [s["session_id"] for s in json.loads((tmp_path / "chat_history.json").read_text())] == [keep]
