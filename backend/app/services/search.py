import re
import sqlite3

_TOKEN = re.compile(r"[^\w]+", re.UNICODE)


def fts_query(raw: str) -> str | None:
    """Turn typed text into an FTS5 prefix query. Empty input matches nothing."""
    words = [part for part in _TOKEN.split(raw.casefold()) if part]
    if not words:
        return None
    return " AND ".join(f'"{word}"*' for word in words[:8])


def search_files(db: sqlite3.Connection, owner_id: str, raw: str, limit: int = 50) -> list[sqlite3.Row]:
    query = fts_query(raw)
    if query is None:
        return []
    try:
        return db.execute(
            """SELECT files.* FROM files_fts
               JOIN files ON files.rowid = files_fts.rowid
               WHERE files_fts MATCH ? AND files.owner_id = ?
               ORDER BY bm25(files_fts), files.uploaded_at DESC
               LIMIT ?""",
            (query, owner_id, limit),
        ).fetchall()
    except sqlite3.OperationalError:
        needle = f"%{raw.strip()}%"
        return db.execute(
            """SELECT * FROM files
               WHERE owner_id = ? AND name LIKE ? COLLATE NOCASE
               ORDER BY uploaded_at DESC LIMIT ?""",
            (owner_id, needle, limit),
        ).fetchall()
