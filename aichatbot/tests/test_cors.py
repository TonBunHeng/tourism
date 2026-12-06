import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.config import Settings

client = TestClient(app)


def preflight(origin: str):
    return client.options(
        "/api/chat",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )


@pytest.mark.parametrize("origin", [
    "http://localhost:5175",
    "http://127.0.0.1:5174",
    "http://192.168.1.20:5175",
    "http://10.0.0.7:5175",
    "http://172.20.1.5:5175",
])
def test_local_and_lan_origins_are_allowed(origin):
    res = preflight(origin)
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == origin

    res = client.get("/api/health", headers={"Origin": origin})
    assert res.headers.get("access-control-allow-origin") == origin


@pytest.mark.parametrize("origin", [
    "https://evil.example.com",
    "http://192.168.1.20.evil.com",
    "http://localhost.evil.com",
    "http://172.32.0.1:5175",
    "null",
])
def test_other_origins_are_rejected(origin):
    res = preflight(origin)
    assert res.status_code == 400
    assert "access-control-allow-origin" not in res.headers

    res = client.get("/api/health", headers={"Origin": origin})
    assert "access-control-allow-origin" not in res.headers


def test_wildcard_origin_is_ignored():
    s = Settings(CORS_ORIGINS=["*", "https://travel.example.com/", " https://travel.example.com "])
    assert s.CORS_ORIGINS == ["https://travel.example.com"]


def test_default_origins_have_no_wildcard():
    assert "*" not in Settings.model_fields["CORS_ORIGINS"].default
