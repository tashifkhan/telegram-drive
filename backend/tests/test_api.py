import hashlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    db_path = tmp_path / "tgdrive.db"
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{db_path}")
    monkeypatch.setattr(settings, "secret_key", "test-secret")
    monkeypatch.setattr(settings, "bot_tokens", "")
    monkeypatch.setattr(settings, "storage_chat_id", "")
    from app.routers import files

    files.OBJECTS = tmp_path / "objects"
    with TestClient(app) as test_client:
        yield test_client


def register(client: TestClient, email: str = "ada@example.com") -> str:
    response = client.post(
        "/api/auth/register",
        json={"fullName": "Ada Lovelace", "email": email, "password": "correct horse"},
    )
    assert response.status_code == 201, response.text
    return response.json()["token"]


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health_names_the_real_stack(client: TestClient) -> None:
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["telegramConfigured"] is False
    assert "SQLite" in body["architecture"]
    assert "Flask" not in body["architecture"]


def test_register_login_and_default_folders(client: TestClient) -> None:
    token = register(client)
    me = client.get("/api/auth/me", headers=auth(token))
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "ada@example.com"
    folders = client.get("/api/folders", headers=auth(token)).json()["folders"]
    assert {row["name"] for row in folders} == {"Documents", "Images", "Archives", "Code & Data"}
    bad = client.post("/api/auth/login", json={"email": "ada@example.com", "password": "nope"})
    assert bad.status_code == 401


def test_upload_stores_bytes_and_blocks_other_users(client: TestClient) -> None:
    token = register(client)
    other = register(client, "grace@example.com")
    payload = b"telegram drive payload"
    uploaded = client.post(
        "/api/files/upload",
        headers=auth(token),
        files={"files": ("notes.py", payload, "text/x-python")},
    )
    assert uploaded.status_code == 201, uploaded.text
    record = uploaded.json()["files"][0]
    assert record["storageMode"] == "local-relay"
    assert record["sha256"] == hashlib.sha256(payload).hexdigest()
    assert record["fileName"] == "notes.py"
    assert record["category"] == "Code & Data"
    downloaded = client.get(f"/api/files/{record['id']}/download", headers=auth(token))
    assert downloaded.status_code == 200
    assert downloaded.content == payload
    denied = client.get(f"/api/files/{record['id']}/download", headers=auth(other))
    assert denied.status_code == 404


def test_duplicate_content_is_reused(client: TestClient) -> None:
    token = register(client)
    files = {"files": ("a.txt", b"same-bytes", "text/plain")}
    first = client.post("/api/files/upload", headers=auth(token), files=files).json()["files"][0]
    second = client.post(
        "/api/files/upload",
        headers=auth(token),
        files={"files": ("b.txt", b"same-bytes", "text/plain")},
    ).json()["files"][0]
    assert second["duplicateOf"] == first["id"]
    listing = client.get("/api/files", headers=auth(token)).json()["files"]
    assert len(listing) == 1


def test_nested_folder_and_move(client: TestClient) -> None:
    token = register(client)
    parent = client.post(
        "/api/folders",
        headers=auth(token),
        json={"name": "Projects"},
    ).json()["folder"]
    child = client.post(
        "/api/folders",
        headers=auth(token),
        json={"name": "Telegram Drive", "parentId": parent["id"]},
    )
    assert child.status_code == 201
    again = client.post("/api/folders", headers=auth(token), json={"name": "projects"})
    assert again.status_code == 409
    uploaded = client.post(
        "/api/files/upload",
        headers=auth(token),
        files={"files": ("spec.md", b"# spec", "text/markdown")},
    ).json()["files"][0]
    moved = client.patch(
        f"/api/files/{uploaded['id']}/move",
        headers=auth(token),
        json={"folderId": parent["id"]},
    )
    assert moved.status_code == 200
    assert moved.json()["file"]["folderId"] == parent["id"]
    contents = client.get(f"/api/folders/{parent['id']}", headers=auth(token)).json()
    assert contents["files"][0]["name"] == "spec.md"
    assert contents["folders"][0]["name"] == "Telegram Drive"


def test_search_is_owner_scoped(client: TestClient) -> None:
    token = register(client)
    other = register(client, "grace@example.com")
    client.post(
        "/api/files/upload",
        headers=auth(token),
        files={"files": ("roadmap.md", b"plan", "text/markdown")},
    )
    client.post(
        "/api/files/upload",
        headers=auth(other),
        files={"files": ("roadmap-secret.md", b"nope", "text/markdown")},
    )
    hits = client.get("/api/search", headers=auth(token), params={"q": "road"}).json()["files"]
    assert [row["fileName"] for row in hits] == ["roadmap.md"]


def test_parallel_requests_all_see_the_signed_in_user(client: TestClient) -> None:
    # The drive page loads folders, files, and stats at once. A connection shared
    # across the thread pool used to drop the user row and answer 401.
    from concurrent.futures import ThreadPoolExecutor

    headers = auth(register(client))
    paths = ["/api/folders", "/api/files", "/api/dashboard/stats", "/api/auth/me"] * 25
    with ThreadPoolExecutor(max_workers=12) as pool:
        codes = list(pool.map(lambda path: client.get(path, headers=headers).status_code, paths))
    assert codes == [200] * len(paths)
