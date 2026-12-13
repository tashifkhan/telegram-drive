"""Settings an admin can change from the UI.

Values saved here override .env and apply to the running process, so a new
bot token or chat ID takes effect without a restart.
"""

import secrets
import sqlite3
from datetime import UTC, datetime
from typing import Any

from app.core.config import settings

# Fields the UI may write, with the type each one is stored as.
EDITABLE: dict[str, type] = {
    "bot_tokens": str,
    "storage_chat_id": str,
    "import_schedule": str,
    "import_owner_email": str,
    "max_upload_bytes": int,
    "access_token_expire_minutes": int,
    "allow_signups": bool,
}

# What .env (or the built-in default) said before any saved value was applied.
ENV_VALUES: dict[str, Any] = {key: getattr(settings, key) for key in EDITABLE}
SECRET_FROM_ENV = bool(settings.secret_key)
_saved: set[str] = set()


def _decode(kind: type, raw: str) -> Any:
    if kind is bool:
        return raw == "1"
    if kind is int:
        return int(raw)
    return raw


def _encode(value: Any) -> str:
    if isinstance(value, bool):
        return "1" if value else "0"
    return str(value)


def load(db: sqlite3.Connection) -> None:
    """Apply saved values, and keep one signing key across restarts.

    Call once at startup. It records what .env said before applying saved values.
    """
    global SECRET_FROM_ENV
    ENV_VALUES.update({key: getattr(settings, key) for key in EDITABLE})
    SECRET_FROM_ENV = bool(settings.secret_key)
    _saved.clear()
    for row in db.execute("SELECT key, value FROM app_settings"):
        kind = EDITABLE.get(row["key"])
        if kind is None:
            continue
        setattr(settings, row["key"], _decode(kind, row["value"]))
        _saved.add(row["key"])
    if not SECRET_FROM_ENV:
        row = db.execute("SELECT value FROM app_settings WHERE key = 'secret_key'").fetchone()
        if row is None:
            _put(db, "secret_key", secrets.token_hex(32))
            db.commit()
            row = db.execute("SELECT value FROM app_settings WHERE key = 'secret_key'").fetchone()
        settings.secret_key = row["value"]


def _put(db: sqlite3.Connection, key: str, value: str) -> None:
    db.execute(
        """INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at""",
        (key, value, datetime.now(UTC).isoformat()),
    )


def save(db: sqlite3.Connection, updates: dict[str, Any]) -> None:
    for key, value in updates.items():
        kind = EDITABLE[key]
        if kind is str:
            value = str(value).strip()
        _put(db, key, _encode(value))
        setattr(settings, key, value)
        _saved.add(key)
    db.commit()


def reset(db: sqlite3.Connection, key: str) -> None:
    """Forget the saved value and go back to .env."""
    db.execute("DELETE FROM app_settings WHERE key = ?", (key,))
    db.commit()
    setattr(settings, key, ENV_VALUES[key])
    _saved.discard(key)


def source(key: str) -> str:
    if key in _saved:
        return "app"
    return "env" if ENV_VALUES.get(key) not in ("", None) else "default"


def rotate_secret(db: sqlite3.Connection) -> None:
    """Sign every session out. A key that comes from .env has to be changed there."""
    if SECRET_FROM_ENV:
        raise RuntimeError("SECRET_KEY is set in .env. Change it there to sign everyone out.")
    value = secrets.token_hex(32)
    _put(db, "secret_key", value)
    db.commit()
    settings.secret_key = value
