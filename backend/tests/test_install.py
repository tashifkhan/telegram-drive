from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from typer.testing import CliRunner

from app.cli import app as cli
from app.core.config import settings
from app.db import connect
from app.main import serve_web
from app.services import runtime


@pytest.fixture
def fresh(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{tmp_path / 'tgdrive.db'}")
    monkeypatch.setattr(settings, "secret_key", "")
    for key in runtime.EDITABLE:
        monkeypatch.setattr(settings, key, getattr(settings, key))
    return tmp_path


def test_web_app_is_served_with_a_fallback_to_the_shell(tmp_path: Path) -> None:
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app-123.js").write_text("console.log(1)")
    (tmp_path / "_shell.html").write_text("<html>shell</html>")
    (tmp_path.parent / "secret.txt").write_text("nope")
    web = FastAPI()

    @web.get("/api/health")
    def health() -> dict[str, bool]:
        return {"ok": True}

    serve_web(web, tmp_path)
    client = TestClient(web)
    asset = client.get("/assets/app-123.js")
    assert asset.text == "console.log(1)"
    assert "immutable" in asset.headers["cache-control"]
    assert client.get("/settings?tab=storage").text == "<html>shell</html>"
    assert client.get("/").text == "<html>shell</html>"
    assert client.get("/api/health").json() == {"ok": True}
    assert client.get("/api/missing").status_code == 404
    assert "nope" not in client.get("/../secret.txt").text


def test_setup_wizard_creates_the_admin_and_saves_settings(fresh: Path) -> None:
    answers = [
        "ada@example.com",  # email
        "Ada",  # name
        "short",  # too short, asked again
        "correct horse",
        "correct horse",
        "",  # no bot token, files stay local
        "200",  # upload limit in MB
        "n",  # signups closed
    ]
    result = CliRunner().invoke(cli, ["setup"], input="".join(f"{line}\n" for line in answers))
    assert result.exit_code == 0, result.output
    assert "Saved" in result.output

    db = connect(settings.sqlite_path)
    row = db.execute("SELECT email, is_admin FROM users").fetchone()
    assert (row["email"], row["is_admin"]) == ("ada@example.com", 1)
    saved = dict(db.execute("SELECT key, value FROM app_settings").fetchall())
    db.close()
    assert saved["max_upload_bytes"] == str(200 * 1024 * 1024)
    assert saved["allow_signups"] == "0"

    again = CliRunner().invoke(cli, ["setup"], input="n\n\n200\nn\n")
    assert again.exit_code == 0, again.output
    assert "Admin account already exists" in again.output


def test_status_and_users_list_the_drive(fresh: Path) -> None:
    runner = CliRunner()
    runner.invoke(cli, ["create-user", "ada@example.com", "--name", "Ada", "--password", "correct horse"])
    status = runner.invoke(cli, ["status", "--no-check"])
    assert status.exit_code == 0, status.output
    assert "ada@example.com" in status.output
    users = runner.invoke(cli, ["users"])
    assert "admin" in users.output
    demote = runner.invoke(cli, ["promote", "ada@example.com", "--demote"])
    assert demote.exit_code == 1
    reset = runner.invoke(cli, ["reset-password", "ada@example.com", "--password", "another one"])
    assert reset.exit_code == 0, reset.output
