from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.services import runtime


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{tmp_path / 'tgdrive.db'}")
    monkeypatch.setattr(settings, "secret_key", "")
    # The settings page writes straight onto settings. Patch every field so
    # monkeypatch puts the originals back after the test.
    for key in runtime.EDITABLE:
        monkeypatch.setattr(settings, key, getattr(settings, key))
    monkeypatch.setattr(settings, "bot_tokens", "")
    monkeypatch.setattr(settings, "storage_chat_id", "")
    monkeypatch.setattr(settings, "import_schedule", "")
    monkeypatch.setattr(settings, "allow_signups", True)
    from app.routers import files

    files.OBJECTS = tmp_path / "objects"
    with TestClient(app) as test_client:
        yield test_client


def register(client: TestClient, email: str) -> dict:
    response = client.post(
        "/api/auth/register",
        json={"fullName": "Test Person", "email": email, "password": "correct horse"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_first_account_is_admin_and_others_are_not(client: TestClient) -> None:
    owner = register(client, "owner@example.com")
    guest = register(client, "guest@example.com")
    assert owner["user"]["role"] == "admin"
    assert guest["user"]["role"] == "user"
    assert client.get("/api/admin/settings", headers=auth(guest["token"])).status_code == 403
    assert client.get("/api/admin/settings", headers=auth(owner["token"])).status_code == 200


def test_settings_apply_without_restart(client: TestClient) -> None:
    owner = register(client, "owner@example.com")
    headers = auth(owner["token"])
    response = client.patch(
        "/api/admin/settings",
        headers=headers,
        json={"storageChatId": "-1001234567890", "importSchedule": "10 4 * * *", "importOwnerEmail": "owner@example.com", "maxUploadMb": 40},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["telegram"]["storageChatId"] == "-1001234567890"
    assert body["telegram"]["source"]["chat"] == "app"
    assert body["import"]["nextRun"] is not None
    assert body["limits"]["maxUploadMb"] == 40
    assert client.get("/api/health").json()["importScheduled"] is True


def test_bad_values_are_rejected_with_a_reason(client: TestClient) -> None:
    headers = auth(register(client, "owner@example.com")["token"])
    bad_cron = client.patch("/api/admin/settings", headers=headers, json={"importSchedule": "every day"})
    assert bad_cron.status_code == 400
    assert "five cron fields" in bad_cron.json()["error"]
    bad_chat = client.patch("/api/admin/settings", headers=headers, json={"storageChatId": "my channel"})
    assert bad_chat.status_code == 400
    unknown_owner = client.patch("/api/admin/settings", headers=headers, json={"importOwnerEmail": "nobody@example.com"})
    assert unknown_owner.status_code == 400


def test_bot_token_is_checked_and_never_returned(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    headers = auth(register(client, "owner@example.com")["token"])
    token = "123456789:AAExampleSecretPartThatStaysOnTheServer"

    async def fake_get_me(value: str) -> dict[str, object]:
        assert value == token
        return {"id": "123456789", "username": "drive_store_bot", "name": "Drive"}

    monkeypatch.setattr("app.routers.admin.get_me", fake_get_me)
    response = client.post("/api/admin/telegram/bots", headers=headers, json={"token": token})
    assert response.status_code == 201, response.text
    assert "AAExampleSecret" not in response.text
    assert response.json()["telegram"]["bots"] == [{"id": "123456789", "hint": "123456789:…rver", "username": "drive_store_bot"}]
    assert settings.tokens == [token]

    again = client.post("/api/admin/telegram/bots", headers=headers, json={"token": token})
    assert again.status_code == 409

    client.patch("/api/admin/settings", headers=headers, json={"storageChatId": "-100555"})
    assert client.get("/api/health").json()["telegramConfigured"] is True

    removed = client.delete("/api/admin/telegram/bots/123456789", headers=headers)
    assert removed.json()["telegram"]["bots"] == []
    assert client.get("/api/health").json()["telegramConfigured"] is False


def test_signups_can_be_closed(client: TestClient) -> None:
    headers = auth(register(client, "owner@example.com")["token"])
    client.patch("/api/admin/settings", headers=headers, json={"allowSignups": False})
    assert client.get("/api/health").json()["signupsOpen"] is False
    blocked = client.post(
        "/api/auth/register",
        json={"fullName": "Late Person", "email": "late@example.com", "password": "correct horse"},
    )
    assert blocked.status_code == 403


def test_signing_key_survives_restart_and_rotation_signs_others_out(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{tmp_path / 'tgdrive.db'}")
    monkeypatch.setattr(settings, "secret_key", "")
    for key in runtime.EDITABLE:
        monkeypatch.setattr(settings, key, getattr(settings, key))
    monkeypatch.setattr(settings, "import_schedule", "")
    with TestClient(app) as first:
        owner = register(first, "owner@example.com")
        guest = register(first, "guest@example.com")
        first_key = settings.secret_key
    assert first_key

    # A second startup on the same database keeps the key, so sessions stay valid.
    settings.secret_key = ""
    with TestClient(app) as restarted:
        assert settings.secret_key == first_key
        assert restarted.get("/api/auth/me", headers=auth(guest["token"])).status_code == 200
        rotated = restarted.post("/api/admin/sessions/rotate", headers=auth(owner["token"]))
        assert rotated.status_code == 200
        assert restarted.get("/api/auth/me", headers=auth(guest["token"])).status_code == 401
        assert restarted.get("/api/auth/me", headers=auth(rotated.json()["token"])).status_code == 200


def test_admin_cannot_demote_themselves(client: TestClient) -> None:
    owner = register(client, "owner@example.com")
    guest = register(client, "guest@example.com")
    headers = auth(owner["token"])
    assert client.patch(f"/api/admin/users/{owner['user']['id']}", headers=headers, json={"isAdmin": False}).status_code == 400
    promoted = client.patch(f"/api/admin/users/{guest['user']['id']}", headers=headers, json={"isAdmin": True})
    assert [user["isAdmin"] for user in promoted.json()["users"]] == [True, True]
