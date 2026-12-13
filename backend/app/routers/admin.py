"""Settings page routes. Admins only.

Bot tokens never leave the server whole. The page sees the bot's ID, its
username, and the last four characters.
"""

import sqlite3
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import scheduler
from app.core.config import settings
from app.core.security import issue_token
from app.db import get_conn
from app.deps import current_user
from app.services import runtime
from app.services.jobs import import_channel
from app.services.queue import wake
from app.services.telegram import (
    TelegramError,
    bot_id,
    check_chat,
    get_me,
    mask,
    recent_chats,
    send_probe,
)

router = APIRouter(prefix="/api/admin", tags=["admin"])

# Telegram's Bot API refuses documents over 50 MB.
TELEGRAM_LIMIT = 50 * 1024 * 1024
# Bot usernames we've already asked Telegram for, by bot ID. Saves a getMe per page load.
USERNAMES: dict[str, str] = {}


def require_admin(user: sqlite3.Row = Depends(current_user)) -> sqlite3.Row:
    if not user["is_admin"]:
        raise HTTPException(status_code=403, detail="Only an admin can change drive settings.")
    return user


class SettingsPatch(BaseModel):
    storageChatId: str | None = Field(default=None, max_length=64)
    importSchedule: str | None = Field(default=None, max_length=64)
    importOwnerEmail: str | None = Field(default=None, max_length=254)
    maxUploadMb: int | None = Field(default=None, ge=1, le=2000)
    sessionHours: int | None = Field(default=None, ge=1, le=24 * 90)
    allowSignups: bool | None = None


class TokenIn(BaseModel):
    token: str = Field(min_length=20, max_length=128)


class AdminToggle(BaseModel):
    isAdmin: bool


def _queue_counts(db: sqlite3.Connection) -> dict[str, int]:
    counts = {"queued": 0, "running": 0, "error": 0}
    for row in db.execute("SELECT status, COUNT(*) AS n FROM upload_jobs GROUP BY status"):
        if row["status"] in counts:
            counts[row["status"]] = row["n"]
    counts["local"] = db.execute(
        "SELECT COUNT(*) AS n FROM files WHERE storage_mode = 'local-relay' AND disk_object_key IS NOT NULL"
    ).fetchone()["n"]
    return counts


def _state(db: sqlite3.Connection) -> dict[str, object]:
    runs = db.execute(
        "SELECT * FROM job_runs ORDER BY started_at DESC LIMIT 8"
    ).fetchall()
    users = db.execute(
        """SELECT users.*, (SELECT COUNT(*) FROM files WHERE files.owner_id = users.id) AS file_count
           FROM users ORDER BY created_at"""
    ).fetchall()
    return {
        "telegram": {
            "configured": settings.telegram_configured,
            "bots": [
                {"id": bot_id(token), "hint": mask(token), "username": USERNAMES.get(bot_id(token), "")}
                for token in settings.tokens
            ],
            "storageChatId": settings.storage_chat_id,
            "source": {
                "bots": runtime.source("bot_tokens"),
                "chat": runtime.source("storage_chat_id"),
            },
        },
        "import": {
            "schedule": settings.import_schedule,
            "ownerEmail": settings.import_owner_email,
            "nextRun": scheduler.next_run(),
            "runs": [
                {
                    "id": row["id"],
                    "status": row["status"],
                    "detail": row["detail"],
                    "startedAt": row["started_at"],
                    "finishedAt": row["finished_at"],
                }
                for row in runs
            ],
        },
        "queue": _queue_counts(db),
        "limits": {
            "maxUploadMb": settings.max_upload_bytes // (1024 * 1024),
            "telegramLimitMb": TELEGRAM_LIMIT // (1024 * 1024),
        },
        "security": {
            "sessionHours": max(1, settings.access_token_expire_minutes // 60),
            "allowSignups": settings.allow_signups,
            "secretSource": "env" if runtime.SECRET_FROM_ENV else "app",
        },
        "users": [
            {
                "id": row["id"],
                "fullName": row["full_name"],
                "email": row["email"],
                "isAdmin": bool(row["is_admin"]),
                "fileCount": row["file_count"],
                "createdAt": row["created_at"],
            }
            for row in users
        ],
    }


@router.get("/settings")
def read_settings(_: sqlite3.Row = Depends(require_admin), db: sqlite3.Connection = Depends(get_conn)) -> dict[str, object]:
    return _state(db)


@router.patch("/settings")
async def update_settings(
    body: SettingsPatch,
    _: sqlite3.Row = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, object]:
    updates: dict[str, object] = {}
    if body.storageChatId is not None:
        chat = body.storageChatId.strip()
        if chat and not (chat.lstrip("-").isdigit() or chat.startswith("@")):
            raise HTTPException(status_code=400, detail="Use the numeric chat ID (like -1001234567890) or a public @channel name.")
        updates["storage_chat_id"] = chat
    if body.importSchedule is not None:
        schedule = " ".join(body.importSchedule.split())
        if schedule:
            try:
                scheduler.validate(schedule)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=f"That schedule won't run. {exc}") from exc
        updates["import_schedule"] = schedule
    if body.importOwnerEmail is not None:
        email = body.importOwnerEmail.strip().lower()
        if email and db.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone() is None:
            raise HTTPException(status_code=400, detail=f"No account uses {email}.")
        updates["import_owner_email"] = email
    if body.maxUploadMb is not None:
        updates["max_upload_bytes"] = body.maxUploadMb * 1024 * 1024
    if body.sessionHours is not None:
        updates["access_token_expire_minutes"] = body.sessionHours * 60
    if body.allowSignups is not None:
        updates["allow_signups"] = body.allowSignups
    runtime.save(db, updates)
    if "import_schedule" in updates:
        # Async route on purpose: APScheduler binds to the running event loop.
        scheduler.reload()
    return _state(db)


@router.post("/telegram/bots", status_code=201)
async def add_bot(
    body: TokenIn,
    _: sqlite3.Row = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, object]:
    token = body.token.strip()
    if ":" not in token:
        raise HTTPException(status_code=400, detail="That doesn't look like a bot token. It has the form 123456789:AA…")
    if any(bot_id(existing) == bot_id(token) for existing in settings.tokens):
        raise HTTPException(status_code=409, detail="That bot is already added.")
    try:
        info = await get_me(token)
    except TelegramError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    USERNAMES[str(info["id"])] = str(info["username"])
    runtime.save(db, {"bot_tokens": ",".join([*settings.tokens, token])})
    wake()
    return {"bot": info, **_state(db)}


@router.delete("/telegram/bots/{bot}")
def remove_bot(
    bot: str,
    _: sqlite3.Row = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, object]:
    remaining = [token for token in settings.tokens if bot_id(token) != bot]
    if len(remaining) == len(settings.tokens):
        raise HTTPException(status_code=404, detail="No bot with that ID.")
    runtime.save(db, {"bot_tokens": ",".join(remaining)})
    return _state(db)


@router.post("/telegram/check")
async def check_telegram(_: sqlite3.Row = Depends(require_admin)) -> dict[str, object]:
    """Ask Telegram about every bot and whether each one can post to the chat."""
    chat_id = settings.storage_chat_id.strip()
    results = []
    for token in settings.tokens:
        entry: dict[str, object] = {"id": bot_id(token), "hint": mask(token)}
        try:
            entry["bot"] = await get_me(token)
            USERNAMES[entry["id"]] = str(entry["bot"]["username"])
        except TelegramError as exc:
            entry["ok"] = False
            entry["error"] = str(exc)
            results.append(entry)
            continue
        if not chat_id:
            entry["ok"] = False
            entry["error"] = "Set the storage chat ID first."
        else:
            chat = await check_chat(token, chat_id)
            entry["chat"] = chat
            entry["ok"] = bool(chat["ok"])
            entry["error"] = chat.get("error")
        results.append(entry)
    return {
        "checkedAt": datetime.now(UTC).isoformat(),
        "ok": bool(results) and all(item["ok"] for item in results),
        "bots": results,
    }


@router.post("/telegram/discover")
async def discover_chats(_: sqlite3.Row = Depends(require_admin)) -> dict[str, object]:
    """Channels and groups the bots were added to, so nobody has to hunt for -100… IDs."""
    if not settings.tokens:
        raise HTTPException(status_code=400, detail="Add a bot first.")
    chats: dict[str, dict[str, str]] = {}
    errors: list[str] = []
    for token in settings.tokens:
        try:
            for chat in await recent_chats(token):
                chats.setdefault(chat["id"], chat)
        except TelegramError as exc:
            errors.append(str(exc))
    return {"chats": list(chats.values()), "errors": errors}


@router.post("/telegram/test-upload")
async def test_upload(_: sqlite3.Row = Depends(require_admin)) -> dict[str, object]:
    if not settings.telegram_configured:
        raise HTTPException(status_code=400, detail="Add a bot and a storage chat ID first.")
    result = await send_probe(settings.tokens[0], settings.storage_chat_id.strip())
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=str(result["error"]))
    return result


@router.post("/queue/send-local")
def send_local(_: sqlite3.Row = Depends(require_admin), db: sqlite3.Connection = Depends(get_conn)) -> dict[str, object]:
    """Queue every file still on local disk for Telegram."""
    if not settings.telegram_configured:
        raise HTTPException(status_code=400, detail="Connect Telegram before moving files there.")
    now = datetime.now(UTC).isoformat()
    rows = db.execute(
        "SELECT id FROM files WHERE storage_mode = 'local-relay' AND disk_object_key IS NOT NULL"
    ).fetchall()
    for row in rows:
        db.execute(
            """INSERT INTO upload_jobs (id, file_id, status, attempts, detail, created_at, updated_at)
               VALUES (lower(hex(randomblob(16))), ?, 'queued', 0, '', ?, ?)
               ON CONFLICT(file_id) DO UPDATE SET status = 'queued', attempts = 0, detail = '', updated_at = excluded.updated_at""",
            (row["id"], now, now),
        )
    db.commit()
    wake()
    return {"queued": len(rows), **_state(db)}


@router.post("/queue/retry")
def retry_failed(_: sqlite3.Row = Depends(require_admin), db: sqlite3.Connection = Depends(get_conn)) -> dict[str, object]:
    changed = db.execute(
        "UPDATE upload_jobs SET status = 'queued', attempts = 0, updated_at = ? WHERE status = 'error'",
        (datetime.now(UTC).isoformat(),),
    ).rowcount
    db.commit()
    wake()
    return {"queued": changed, **_state(db)}


@router.post("/import/run")
async def run_import(_: sqlite3.Row = Depends(require_admin), db: sqlite3.Connection = Depends(get_conn)) -> dict[str, object]:
    result = await import_channel(db)
    return {"result": result, **_state(db)}


@router.post("/sessions/rotate")
def rotate_sessions(user: sqlite3.Row = Depends(require_admin), db: sqlite3.Connection = Depends(get_conn)) -> dict[str, str]:
    try:
        runtime.rotate_secret(db)
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    # Everyone else is signed out. The admin who asked keeps working.
    return {"token": issue_token(user["id"])}


@router.patch("/users/{user_id}")
def set_admin(
    user_id: str,
    body: AdminToggle,
    me: sqlite3.Row = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, object]:
    if user_id == me["id"] and not body.isAdmin:
        raise HTTPException(status_code=400, detail="You can't remove your own admin access. Promote someone else first, and let them do it.")
    if db.execute("SELECT 1 FROM users WHERE id = ?", (user_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="No such account.")
    db.execute("UPDATE users SET is_admin = ? WHERE id = ?", (1 if body.isAdmin else 0, user_id))
    db.commit()
    return _state(db)
