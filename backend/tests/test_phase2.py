import os
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from typer.testing import CliRunner

from app.cli import app as cli
from app.core.config import settings
from app.db import connect
from app.main import app
from app.services.catalog import breadcrumb, clear_breadcrumb_cache
from app.services.jobs import import_channel
from app.services.telegram import TelegramError, TelegramPool


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    db_path = tmp_path / "tgdrive.db"
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{db_path}")
    monkeypatch.setattr(settings, "secret_key", "test-secret")
    monkeypatch.setattr(settings, "bot_tokens", "")
    monkeypatch.setattr(settings, "storage_chat_id", "")
    monkeypatch.setattr(settings, "import_schedule", "")
    monkeypatch.setattr(settings, "import_owner_email", "")
    from app.routers import files

    files.OBJECTS = tmp_path / "objects"
    clear_breadcrumb_cache()
    with TestClient(app) as test_client:
        yield test_client
    clear_breadcrumb_cache()


def register(client: TestClient, email: str = "ada@example.com") -> str:
    response = client.post(
        "/api/auth/register",
        json={"fullName": "Ada Lovelace", "email": email, "password": "correct horse"},
    )
    assert response.status_code == 201, response.text
    return response.json()["token"]


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_breadcrumb_is_cached_until_a_folder_changes(client: TestClient) -> None:
    token = register(client)
    parent = client.post("/api/folders", headers=auth(token), json={"name": "Projects"}).json()["folder"]
    child = client.post(
        "/api/folders",
        headers=auth(token),
        json={"name": "Drive", "parentId": parent["id"]},
    ).json()["folder"]
    from app.main import db
    from app.services.catalog import _breadcrumb

    owner = db.execute("SELECT id FROM users").fetchone()["id"]
    clear_breadcrumb_cache()
    first = breadcrumb(db, owner, child["id"])
    before = _breadcrumb.cache_info()
    second = breadcrumb(db, owner, child["id"])
    after = _breadcrumb.cache_info()
    assert first == ("Projects", "Drive")
    assert second == first
    assert after.misses == before.misses
    assert after.hits == before.hits + 1
    contents = client.get(f"/api/folders/{child['id']}", headers=auth(token)).json()
    assert contents["breadcrumb"] == ["Projects", "Drive"]


def test_import_files_new_documents_as_orphans(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{tmp_path / 'tgdrive.db'}")
    db = connect(settings.sqlite_path)
    from app.services.catalog import ensure_user

    user = ensure_user(db, "Ada", "ada@example.com", "correct horse")
    documents = [
        {
            "message_id": 4,
            "telegram_file_id": "tg-1",
            "file_unique_id": "uniq-1",
            "name": "notes.txt",
            "mime": "text/plain",
            "size": 12,
        }
    ]
    from app.services.catalog import import_documents

    first = import_documents(db, user["id"], documents, "channel:test**")
    second = import_documents(db, user["id"], documents, "channel:test**")
    assert first == {"added": 1, "skipped": 0}
    assert second == {"added": 0, "skipped": 1}
    row = db.execute("SELECT is_orphan, folder_id, sha256 FROM files").fetchone()
    assert row["is_orphan"] == 1
    assert row["folder_id"] is None
    assert row["sha256"] == "telegram:uniq-1"
    db.close()


def test_import_channel_records_a_run(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{tmp_path / 'tgdrive.db'}")
    monkeypatch.setattr(settings, "bot_tokens", "token-a")
    monkeypatch.setattr(settings, "storage_chat_id", "-100123")
    db = connect(settings.sqlite_path)
    from app.services.catalog import ensure_user

    ensure_user(db, "Ada", "ada@example.com", "correct horse")

    async def fake_recent(self, limit: int = 100):
        del self, limit
        return [
            {
                "message_id": 9,
                "telegram_file_id": "tg-9",
                "file_unique_id": "uniq-9",
                "name": "drop.bin",
                "mime": "application/octet-stream",
                "size": 4,
            }
        ]

    monkeypatch.setattr(TelegramPool, "recent_documents", fake_recent)
    import asyncio

    result = asyncio.run(import_channel(db, "ada@example.com"))
    assert result["status"] == "ok"
    assert result["added"] == 1
    run = db.execute("SELECT status, detail FROM job_runs").fetchone()
    assert run["status"] == "ok"
    assert "added 1" in run["detail"]
    orphan = db.execute("SELECT is_orphan FROM files").fetchone()
    assert orphan["is_orphan"] == 1
    db.close()


def test_cli_create_user_and_files(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{tmp_path / 'tgdrive.db'}")
    monkeypatch.setattr(settings, "secret_key", "")
    runner = CliRunner()
    short = runner.invoke(cli, ["create-user", "ada@example.com", "--name", "Ada", "--password", "secret"])
    assert short.exit_code == 1
    created = runner.invoke(
        cli, ["create-user", "ada@example.com", "--name", "Ada", "--password", "correct horse"]
    )
    assert created.exit_code == 0, created.output
    assert "(admin)" in created.output
    listing = runner.invoke(cli, ["files", "ada@example.com"])
    assert listing.exit_code == 0
    assert "no files" in listing.output
    again = runner.invoke(
        cli, ["create-user", "ada@example.com", "--name", "Ada", "--password", "correct horse"]
    )
    assert again.exit_code == 1


def test_scheduler_stays_off_until_a_schedule_is_set(monkeypatch: pytest.MonkeyPatch) -> None:
    import asyncio

    from app import scheduler

    async def exercise() -> None:
        monkeypatch.setattr(settings, "import_schedule", "")
        scheduler.stop()
        scheduler.scheduler = None
        scheduler.start()
        assert scheduler.scheduler is None
        monkeypatch.setattr(settings, "import_schedule", "10 4 * * *")
        scheduler.start()
        assert scheduler.scheduler is not None
        assert scheduler.scheduler.running
        job = scheduler.scheduler.get_job("import-channel")
        assert job is not None
        assert job.max_instances == 1
        assert job.coalesce is True
        scheduler.stop()
        monkeypatch.setattr(settings, "import_schedule", "")

    asyncio.run(exercise())


def test_get_file_retries_once_on_429() -> None:
    pool = TelegramPool(["token-a", "token-b"], "-100")
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.path)
        if request.url.path.endswith("token-a/getFile"):
            return httpx.Response(429, json={"ok": False, "description": "Too Many Requests"})
        return httpx.Response(200, json={"ok": True, "result": {"file_path": "documents/file.bin"}})

    original = httpx.AsyncClient

    class Patched(original):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, transport=httpx.MockTransport(handler), **kwargs)

    httpx.AsyncClient = Patched
    try:
        import asyncio

        token, path = asyncio.run(pool.file_path("abc"))
    finally:
        httpx.AsyncClient = original
    assert token == "token-b"
    assert path == "documents/file.bin"
    assert len(calls) == 2


def test_get_file_fails_when_the_second_token_is_also_429() -> None:
    pool = TelegramPool(["token-a", "token-b"], "-100")

    def handler(request: httpx.Request) -> httpx.Response:
        del request
        return httpx.Response(429, json={"ok": False})

    original = httpx.AsyncClient

    class Patched(original):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, transport=httpx.MockTransport(handler), **kwargs)

    httpx.AsyncClient = Patched
    try:
        import asyncio

        with pytest.raises(TelegramError, match="429"):
            asyncio.run(pool.file_path("abc"))
    finally:
        httpx.AsyncClient = original


def test_server_starts_without_secret_key_when_port_is_set(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Containers set PORT and no SECRET_KEY. The key lives in SQLite instead.
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{tmp_path / 'tgdrive.db'}")
    monkeypatch.setattr(settings, "secret_key", "")
    monkeypatch.setattr(settings, "import_schedule", "")
    monkeypatch.setenv("PORT", "8000")
    with TestClient(app) as client:
        assert client.get("/api/health").status_code == 200
        assert settings.secret_key
    monkeypatch.delenv("PORT", raising=False)


def test_port_env_does_not_leak() -> None:
    assert os.environ.get("PORT") in (None, "")
