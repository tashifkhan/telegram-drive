import asyncio
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.services import queue
from app.services.catalog import clear_breadcrumb_cache
from app.services.queue import drain
from app.services.telegram import TelegramPool


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{tmp_path / 'tgdrive.db'}")
    monkeypatch.setattr(settings, "secret_key", "test-secret")
    monkeypatch.setattr(settings, "bot_tokens", "")
    monkeypatch.setattr(settings, "storage_chat_id", "")
    monkeypatch.setattr(settings, "import_schedule", "")
    from app.routers import files

    files.OBJECTS = tmp_path / "objects"
    clear_breadcrumb_cache()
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


def test_search_matches_a_prefix_and_ranks_the_name(client: TestClient) -> None:
    token = register(client)
    client.post(
        "/api/files/upload",
        headers=auth(token),
        files={"files": ("roadmap-notes.md", b"plan", "text/markdown")},
    )
    client.post(
        "/api/files/upload",
        headers=auth(token),
        files={"files": ("other.txt", b"nope", "text/plain")},
    )
    hits = client.get("/api/search", headers=auth(token), params={"q": "road"}).json()["files"]
    assert [row["fileName"] for row in hits] == ["roadmap-notes.md"]
    empty = client.get("/api/search", headers=auth(token), params={"q": ""}).json()["files"]
    assert empty == []


def test_search_stays_inside_the_account(client: TestClient) -> None:
    token = register(client)
    other = register(client, "grace@example.com")
    client.post(
        "/api/files/upload",
        headers=auth(token),
        files={"files": ("quarterly.pdf", b"ada", "application/pdf")},
    )
    client.post(
        "/api/files/upload",
        headers=auth(other),
        files={"files": ("quarterly-secret.pdf", b"grace", "application/pdf")},
    )
    hits = client.get("/api/search", headers=auth(token), params={"q": "quarter"}).json()["files"]
    assert [row["fileName"] for row in hits] == ["quarterly.pdf"]


def test_telegram_upload_is_queued_then_sent(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "bot_tokens", "token-a")
    monkeypatch.setattr(settings, "storage_chat_id", "-100")
    sent: list[str] = []

    async def fake_send(self, data: bytes, name: str, mime: str) -> dict[str, str | int]:
        del self, mime
        sent.append(name)
        return {
            "telegram_file_id": "tg-file",
            "file_unique_id": "uniq-file",
            "message_id": 7,
            "channel_ref": "channel:-1001***",
        }

    monkeypatch.setattr(TelegramPool, "send_document", fake_send)
    queue.paused = True
    token = register(client)
    uploaded = client.post(
        "/api/files/upload",
        headers=auth(token),
        files={"files": ("notes.txt", b"hello queue", "text/plain")},
    )
    assert uploaded.status_code == 201, uploaded.text
    record = uploaded.json()["files"][0]
    assert record["uploadStatus"] == "queued"
    assert record["storageMode"] == "local-relay"
    assert sent == []
    downloaded = client.get(f"/api/files/{record['id']}/download", headers=auth(token))
    assert downloaded.content == b"hello queue"

    from app.main import db

    queue.paused = False
    finished = asyncio.run(drain(db, once=True))
    assert finished == 1
    assert sent == ["notes.txt"]
    detail = client.get(f"/api/files/{record['id']}", headers=auth(token)).json()["file"]
    assert detail["uploadStatus"] == "stored"
    assert detail["storageMode"] == "telegram-bot-api"
    assert detail["telegramFileId"] == "tg-file"
    job = db.execute("SELECT status, detail FROM upload_jobs").fetchone()
    assert job["status"] == "stored"
    assert "telegram" in job["detail"]
