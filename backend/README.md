# Telegram Drive API

FastAPI process for the virtual file system described in the root `readme.md`.

Metadata is SQLite (`data/tgdrive.db`): users, nested folders, files, and a separate `telegram_metadata` table. File bytes go to the Telegram Bot API when `BOT_TOKENS` and `STORAGE_CHAT_ID` are set. Otherwise they land in `data/objects/`. Same SHA-256 for the same user reuses the existing record instead of uploading again.

Postgres, Celery, Redis, and Meilisearch are not in this process. Search is a SQL `LIKE` on file names. `tgdrive import-channel` inserts unsorted channel documents as orphans, and `PATCH /api/files/{id}/move` clears that flag. The same import runs from APScheduler when `IMPORT_SCHEDULE` is set. Leave it empty to keep the schedule off. Run one uvicorn worker so the job does not fire twice.

```bash
uv sync --group dev
uv run pytest
uv run uvicorn app.main:app --port 8000 --workers 1
uv run tgdrive --help
```

Copy `.env.example` to `.env` before pointing it at a real bot.
