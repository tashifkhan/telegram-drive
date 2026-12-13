import sqlite3
from collections.abc import Iterator
from pathlib import Path

from app.core.config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS folders (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id),
    name TEXT NOT NULL,
    parent_id TEXT REFERENCES folders(id),
    created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS folders_name
    ON folders(owner_id, ifnull(parent_id, ''), name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id),
    folder_id TEXT REFERENCES folders(id),
    name TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    mime_type TEXT NOT NULL,
    category TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    is_orphan INTEGER NOT NULL DEFAULT 0,
    storage_mode TEXT NOT NULL,
    disk_object_key TEXT,
    uploaded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS telegram_metadata (
    id TEXT PRIMARY KEY,
    file_id TEXT NOT NULL UNIQUE REFERENCES files(id),
    message_id INTEGER NOT NULL,
    channel_ref TEXT NOT NULL,
    telegram_file_id TEXT NOT NULL,
    file_unique_id TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS files_owner ON files(owner_id);
CREATE INDEX IF NOT EXISTS files_folder ON files(folder_id);
CREATE INDEX IF NOT EXISTS files_orphan ON files(owner_id, is_orphan);
CREATE INDEX IF NOT EXISTS files_sha ON files(owner_id, sha256);
CREATE INDEX IF NOT EXISTS folders_owner ON folders(owner_id);

CREATE VIRTUAL TABLE IF NOT EXISTS files_fts USING fts5(
    name,
    category,
    content='files',
    content_rowid='rowid',
    tokenize='porter unicode61'
);

CREATE TRIGGER IF NOT EXISTS files_fts_insert AFTER INSERT ON files BEGIN
    INSERT INTO files_fts(rowid, name, category) VALUES (new.rowid, new.name, new.category);
END;
CREATE TRIGGER IF NOT EXISTS files_fts_delete AFTER DELETE ON files BEGIN
    INSERT INTO files_fts(files_fts, rowid, name, category)
    VALUES ('delete', old.rowid, old.name, old.category);
END;
CREATE TRIGGER IF NOT EXISTS files_fts_update AFTER UPDATE OF name, category ON files BEGIN
    INSERT INTO files_fts(files_fts, rowid, name, category)
    VALUES ('delete', old.rowid, old.name, old.category);
    INSERT INTO files_fts(rowid, name, category) VALUES (new.rowid, new.name, new.category);
END;

CREATE TABLE IF NOT EXISTS upload_jobs (
    id TEXT PRIMARY KEY,
    file_id TEXT NOT NULL UNIQUE REFERENCES files(id),
    status TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS upload_jobs_status ON upload_jobs(status, created_at);

CREATE TABLE IF NOT EXISTS activities (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    action TEXT NOT NULL,
    target_name TEXT NOT NULL,
    detail TEXT NOT NULL,
    timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS job_runs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    status TEXT NOT NULL,
    detail TEXT NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT
);
"""


def connect(path: Path | None = None) -> sqlite3.Connection:
    db_path = path or settings.sqlite_path
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = open_conn(db_path)
    # WAL lets each request read on its own connection while another one writes.
    conn.execute("PRAGMA journal_mode = WAL")
    conn.executescript(SCHEMA)
    migrate(conn)
    # Triggers only cover rows written after the FTS table exists.
    conn.execute(
        """INSERT INTO files_fts(files_fts) VALUES ('rebuild')"""
    )
    conn.commit()
    return conn


def migrate(conn: sqlite3.Connection) -> None:
    columns = {row["name"] for row in conn.execute("PRAGMA table_info(users)")}
    if "is_admin" not in columns:
        conn.execute("ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0")
    # The oldest account runs the drive until someone else is promoted.
    if conn.execute("SELECT 1 FROM users WHERE is_admin = 1").fetchone() is None:
        conn.execute(
            """UPDATE users SET is_admin = 1
               WHERE id = (SELECT id FROM users ORDER BY created_at LIMIT 1)"""
        )


def open_conn(path: Path | None = None) -> sqlite3.Connection:
    conn = sqlite3.connect(path or settings.sqlite_path, check_same_thread=False, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def get_conn() -> Iterator[sqlite3.Connection]:
    # One connection per request. Sync routes run on a thread pool, and a
    # connection shared across threads mixes up cursors under parallel requests.
    conn = open_conn()
    try:
        yield conn
    finally:
        conn.close()
