import sqlite3
import uuid
from datetime import UTC, datetime
from functools import lru_cache

from app.services.files import classify, sanitize_name


def _walk(db: sqlite3.Connection, owner_id: str, folder_id: str) -> tuple[str, ...]:
    names: list[str] = []
    seen: set[str] = set()
    cursor: str | None = folder_id
    while cursor and cursor not in seen:
        seen.add(cursor)
        row = db.execute(
            "SELECT name, parent_id FROM folders WHERE id = ? AND owner_id = ?",
            (cursor, owner_id),
        ).fetchone()
        if row is None:
            break
        names.append(row["name"])
        cursor = row["parent_id"]
    names.reverse()
    return tuple(names)


@lru_cache(maxsize=1024)
def _breadcrumb(owner_id: str, folder_id: str) -> tuple[str, ...]:
    db = _walk_conn
    if not isinstance(db, sqlite3.Connection):
        return ()
    return _walk(db, owner_id, folder_id)


_walk_conn: sqlite3.Connection | None = None


def breadcrumb(db: sqlite3.Connection, owner_id: str, folder_id: str | None) -> tuple[str, ...]:
    """Folder names from the root down to folder_id.

    functools.lru_cache stores the walk, keyed by owner and folder. A hit
    returns the stored tuple and does not query SQLite. Creating a folder
    clears the cache. File bytes are not stored here.
    """
    global _walk_conn
    if not folder_id:
        return ()
    # Hit: the wrapper returns the stored tuple and does not call the body.
    # Miss: the body reads _walk_conn, which is set only for that call.
    _walk_conn = db
    try:
        return _breadcrumb(owner_id, folder_id)
    finally:
        _walk_conn = None


def clear_breadcrumb_cache() -> None:
    _breadcrumb.cache_clear()


def ensure_user(
    db: sqlite3.Connection, full_name: str, email: str, password: str, admin: bool | None = None
) -> sqlite3.Row:
    """Create an account. With admin left as None, the first account becomes admin."""
    from app.core.security import hash_password

    existing = db.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if existing is not None:
        raise ValueError(f"{email} already has an account")
    salt, digest = hash_password(password)
    if admin is None:
        admin = db.execute("SELECT 1 FROM users WHERE is_admin = 1").fetchone() is None
    user_id = str(uuid.uuid4())
    created = datetime.now(UTC).isoformat()
    db.execute(
        """INSERT INTO users (id, full_name, email, password_salt, password_hash, created_at, is_admin)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (user_id, full_name, email, salt, digest, created, 1 if admin else 0),
    )
    for name in ("Documents", "Images", "Archives", "Code & Data"):
        db.execute(
            """INSERT INTO folders (id, owner_id, name, parent_id, created_at)
               VALUES (?, ?, ?, NULL, ?)""",
            (str(uuid.uuid4()), user_id, name, created),
        )
    db.commit()
    clear_breadcrumb_cache()
    return db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()


def import_documents(
    db: sqlite3.Connection,
    owner_id: str,
    documents: list[dict[str, str | int]],
    channel_ref: str,
) -> dict[str, int]:
    """Insert channel documents the catalogue has not seen. Existing ids are skipped."""
    added = 0
    skipped = 0
    now = datetime.now(UTC).isoformat()
    for document in documents:
        unique = str(document["file_unique_id"])
        known = db.execute(
            "SELECT 1 FROM telegram_metadata WHERE file_unique_id = ?",
            (unique,),
        ).fetchone()
        if known is not None:
            skipped += 1
            continue
        name = sanitize_name(str(document["name"]))
        mime = str(document["mime"])
        file_id = str(uuid.uuid4())
        db.execute(
            """INSERT INTO files (
                 id, owner_id, folder_id, name, size_bytes, mime_type, category,
                 sha256, is_orphan, storage_mode, disk_object_key, uploaded_at
               ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 1, 'telegram-bot-api', NULL, ?)""",
            (
                file_id, owner_id, name, int(document["size"]), mime, classify(mime, name),
                f"telegram:{unique}", now,
            ),
        )
        db.execute(
            """INSERT INTO telegram_metadata
               (id, file_id, message_id, channel_ref, telegram_file_id, file_unique_id)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (
                str(uuid.uuid4()), file_id, int(document["message_id"]), channel_ref,
                str(document["telegram_file_id"]), unique,
            ),
        )
        added += 1
    db.commit()
    return {"added": added, "skipped": skipped}


def start_run(db: sqlite3.Connection, name: str) -> str:
    run_id = str(uuid.uuid4())
    db.execute(
        """INSERT INTO job_runs (id, name, status, detail, started_at, finished_at)
           VALUES (?, ?, 'running', '', ?, NULL)""",
        (run_id, name, datetime.now(UTC).isoformat()),
    )
    db.commit()
    return run_id


def finish_run(db: sqlite3.Connection, run_id: str, status: str, detail: str) -> None:
    db.execute(
        "UPDATE job_runs SET status = ?, detail = ?, finished_at = ? WHERE id = ?",
        (status, detail, datetime.now(UTC).isoformat(), run_id),
    )
    db.commit()
