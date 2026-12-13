import sqlite3

from app.core.config import settings
from app.services.catalog import finish_run, import_documents, start_run
from app.services.telegram import TelegramError, pool_from_settings


async def import_channel(db: sqlite3.Connection, owner_email: str | None = None) -> dict[str, int | str]:
    """Pull documents the bot has seen and file the new ones as orphans."""
    email = (owner_email or settings.import_owner_email).strip().lower()
    run_id = start_run(db, "import-channel")
    try:
        if not email:
            raise RuntimeError("IMPORT_OWNER_EMAIL is not set")
        owner = db.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if owner is None:
            raise RuntimeError(f"No account for {email}")
        pool = pool_from_settings()
        if pool is None:
            raise RuntimeError("Telegram is not configured")
        documents = await pool.recent_documents()
        result = import_documents(db, owner["id"], documents, f"channel:{pool.chat_id[:6]}***")
        detail = f"added {result['added']}, skipped {result['skipped']}"
        finish_run(db, run_id, "ok", detail)
        return {"status": "ok", **result}
    except (RuntimeError, TelegramError) as exc:
        finish_run(db, run_id, "error", str(exc))
        return {"status": "error", "detail": str(exc), "added": 0, "skipped": 0}
