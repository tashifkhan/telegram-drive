import asyncio
import sqlite3
import uuid
from datetime import UTC, datetime

from app.services.telegram import TelegramError, pool_from_settings

_worker: asyncio.Task[None] | None = None
_wake: asyncio.Event | None = None
paused = False


def enqueue_upload(db: sqlite3.Connection, file_id: str) -> None:
    now = datetime.now(UTC).isoformat()
    db.execute(
        """INSERT INTO upload_jobs (id, file_id, status, attempts, detail, created_at, updated_at)
           VALUES (?, ?, 'queued', 0, '', ?, ?)""",
        (str(uuid.uuid4()), file_id, now, now),
    )


def upload_status(db: sqlite3.Connection, file_id: str) -> str:
    row = db.execute(
        "SELECT status FROM upload_jobs WHERE file_id = ?",
        (file_id,),
    ).fetchone()
    return row["status"] if row else "stored"


def claim_next(db: sqlite3.Connection) -> sqlite3.Row | None:
    row = db.execute(
        """SELECT upload_jobs.id AS job_id, files.*
           FROM upload_jobs
           JOIN files ON files.id = upload_jobs.file_id
           WHERE upload_jobs.status = 'queued'
           ORDER BY upload_jobs.created_at
           LIMIT 1"""
    ).fetchone()
    if row is None:
        return None
    now = datetime.now(UTC).isoformat()
    updated = db.execute(
        """UPDATE upload_jobs
           SET status = 'running', attempts = attempts + 1, updated_at = ?
           WHERE id = ? AND status = 'queued'""",
        (now, row["job_id"]),
    )
    db.commit()
    if updated.rowcount != 1:
        return None
    return row


def finish_job(db: sqlite3.Connection, job_id: str, status: str, detail: str) -> None:
    db.execute(
        "UPDATE upload_jobs SET status = ?, detail = ?, updated_at = ? WHERE id = ?",
        (status, detail, datetime.now(UTC).isoformat(), job_id),
    )
    db.commit()


async def _send(db: sqlite3.Connection, row: sqlite3.Row) -> None:
    from app.routers.files import OBJECTS
    from app.services.files import object_path

    pool = pool_from_settings()
    key = row["disk_object_key"]
    if pool is None or not key:
        finish_job(db, row["job_id"], "stored", "no telegram relay")
        return
    path = object_path(OBJECTS, key)
    if not path.exists():
        finish_job(db, row["job_id"], "error", "local bytes missing")
        return
    data = path.read_bytes()
    try:
        telegram = await pool.send_document(data, row["name"], row["mime_type"])
    except TelegramError as exc:
        attempts = db.execute(
            "SELECT attempts FROM upload_jobs WHERE id = ?",
            (row["job_id"],),
        ).fetchone()["attempts"]
        status = "error" if attempts >= 3 else "queued"
        finish_job(db, row["job_id"], status, str(exc))
        return
    db.execute(
        """INSERT INTO telegram_metadata
           (id, file_id, message_id, channel_ref, telegram_file_id, file_unique_id)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (
            str(uuid.uuid4()),
            row["id"],
            telegram["message_id"],
            telegram["channel_ref"],
            telegram["telegram_file_id"],
            telegram["file_unique_id"],
        ),
    )
    db.execute(
        "UPDATE files SET storage_mode = 'telegram-bot-api' WHERE id = ?",
        (row["id"],),
    )
    db.commit()
    path.unlink(missing_ok=True)
    db.execute("UPDATE files SET disk_object_key = NULL WHERE id = ?", (row["id"],))
    db.commit()
    finish_job(db, row["job_id"], "stored", "sent to telegram")


async def drain(db: sqlite3.Connection, *, once: bool = False) -> int:
    """Send queued uploads. once=True finishes the current queue and returns."""
    done = 0
    while True:
        if paused and not once:
            await asyncio.sleep(0.05)
            continue
        row = claim_next(db)
        if row is None:
            if once:
                return done
            if _wake is None:
                return done
            _wake.clear()
            try:
                await asyncio.wait_for(_wake.wait(), timeout=2)
            except TimeoutError:
                continue
            continue
        await _send(db, row)
        done += 1


def wake() -> None:
    if _wake is not None:
        _wake.set()


def start(db: sqlite3.Connection) -> None:
    global _worker, _wake
    if _worker is not None and not _worker.done():
        return
    _wake = asyncio.Event()
    _worker = asyncio.get_running_loop().create_task(drain(db))


async def stop() -> None:
    global _worker, _wake
    if _worker is None:
        return
    task = _worker
    _worker = None
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
    _wake = None
