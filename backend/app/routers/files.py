import sqlite3
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, Response, StreamingResponse

from app.core.config import settings
from app.db import get_conn
from app.deps import current_user
from app.routers.auth import record
from app.schemas import FileOut, MoveIn
from app.services.files import classify, object_path, sanitize_name, sha256
from app.services.queue import enqueue_upload, upload_status, wake
from app.services.telegram import TelegramError, pool_from_settings  # TelegramError: download path

router = APIRouter(prefix="/api/files", tags=["files"])
# Local copies live next to the database, so one data directory holds everything.
OBJECTS = settings.sqlite_path.parent / "objects"


def public_file(db: sqlite3.Connection, row: sqlite3.Row) -> FileOut:
    meta = db.execute(
        "SELECT * FROM telegram_metadata WHERE file_id = ?",
        (row["id"],),
    ).fetchone()
    folder_name = row["category"]
    if row["folder_id"]:
        folder = db.execute("SELECT name FROM folders WHERE id = ?", (row["folder_id"],)).fetchone()
        if folder:
            folder_name = folder["name"]
    return FileOut(
        id=row["id"],
        userId=row["owner_id"],
        folderId=row["folder_id"],
        folderName=folder_name,
        fileName=row["name"],
        mimeType=row["mime_type"],
        category=row["category"],
        sizeBytes=row["size_bytes"],
        sha256=row["sha256"],
        telegramFileId=meta["telegram_file_id"] if meta else "",
        telegramMessageId=meta["message_id"] if meta else 0,
        telegramChannelRef=meta["channel_ref"] if meta else "",
        storageMode=row["storage_mode"],
        uploadedAt=row["uploaded_at"],
        isOrphan=bool(row["is_orphan"]),
        uploadStatus=upload_status(db, row["id"]),
    )


def owned_file(db: sqlite3.Connection, file_id: str, owner_id: str) -> sqlite3.Row:
    row = db.execute(
        "SELECT * FROM files WHERE id = ? AND owner_id = ?",
        (file_id, owner_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="File not found.")
    return row


@router.get("")
def list_files(
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, list[FileOut]]:
    rows = db.execute(
        "SELECT * FROM files WHERE owner_id = ? ORDER BY uploaded_at DESC",
        (user["id"],),
    ).fetchall()
    return {"files": [public_file(db, row) for row in rows]}


@router.get("/orphans")
def list_orphans(
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, list[FileOut]]:
    rows = db.execute(
        "SELECT * FROM files WHERE owner_id = ? AND is_orphan = 1 ORDER BY uploaded_at DESC",
        (user["id"],),
    ).fetchall()
    return {"files": [public_file(db, row) for row in rows]}


@router.post("/upload", status_code=201)
async def upload(
    files: list[UploadFile] = File(...),
    folderId: str | None = Form(default=None),
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, list[FileOut]]:
    if not files:
        raise HTTPException(status_code=400, detail="No files provided in multipart upload.")
    if len(files) > 10:
        raise HTTPException(status_code=400, detail="Maximum of 10 files per batch upload.")
    folder_id = folderId.strip() if folderId else None
    if folder_id:
        folder = db.execute(
            "SELECT id FROM folders WHERE id = ? AND owner_id = ?",
            (folder_id, user["id"]),
        ).fetchone()
        if folder is None:
            raise HTTPException(status_code=404, detail="Folder not found.")
    pool = pool_from_settings()
    created: list[FileOut] = []
    try:
        created = await _store_uploads(files, folder_id, user, db, pool)
    except HTTPException:
        db.rollback()
        raise
    db.commit()
    if any(item.uploadStatus == "queued" for item in created):
        wake()
    return {"files": created}


async def _store_uploads(
    files: list[UploadFile],
    folder_id: str | None,
    user: sqlite3.Row,
    db: sqlite3.Connection,
    pool: object,
) -> list[FileOut]:
    from app.services.telegram import TelegramPool

    created: list[FileOut] = []
    telegram_pool = pool if isinstance(pool, TelegramPool) else None
    for upload_file in files:
        data = await upload_file.read()
        if len(data) > settings.max_upload_bytes:
            limit_mb = settings.max_upload_bytes // (1024 * 1024)
            raise HTTPException(status_code=413, detail=f"{upload_file.filename} is over the {limit_mb} MB upload limit.")
        if settings.telegram_configured and len(data) > 50 * 1024 * 1024:
            raise HTTPException(status_code=413, detail=f"{upload_file.filename} is over 50 MB, the most a Telegram bot can upload.")
        name = sanitize_name(upload_file.filename or "untitled-file")
        mime = upload_file.content_type or "application/octet-stream"
        digest = sha256(data)
        existing = db.execute(
            "SELECT * FROM files WHERE owner_id = ? AND sha256 = ?",
            (user["id"], digest),
        ).fetchone()
        if existing is not None:
            view = public_file(db, existing)
            created.append(view.model_copy(update={"duplicateOf": existing["id"]}))
            record(db, user["id"], "upload", name, "Duplicate content, existing record reused")
            continue
        storage_mode = "local-relay"
        disk_key = f"{uuid.uuid4().hex}.bin"
        path = object_path(OBJECTS, disk_key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        queued = telegram_pool is not None
        file_id = str(uuid.uuid4())
        now = datetime.now(UTC).isoformat()
        db.execute(
            """INSERT INTO files (
                 id, owner_id, folder_id, name, size_bytes, mime_type, category,
                 sha256, is_orphan, storage_mode, disk_object_key, uploaded_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)""",
            (
                file_id, user["id"], folder_id, name, len(data), mime, classify(mime, name),
                digest, storage_mode, disk_key, now,
            ),
        )
        if queued:
            enqueue_upload(db, file_id)
        record(db, user["id"], "upload", name, f"{len(data) / 1024:.1f} KB indexed")
        row = db.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
        created.append(public_file(db, row))
    return created


@router.get("/{file_id}")
def file_detail(
    file_id: str,
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, FileOut]:
    row = owned_file(db, file_id, user["id"])
    return {"file": public_file(db, row)}


@router.get("/{file_id}/download")
async def download(
    file_id: str,
    inline: str | None = Query(default=None),
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> Response:
    row = owned_file(db, file_id, user["id"])
    disposition = "inline" if inline == "1" else "attachment"
    ascii_name = "".join(ch if 32 <= ord(ch) < 127 and ch != '"' else "_" for ch in row["name"])
    headers = {
        "Content-Disposition": f'{disposition}; filename="{ascii_name}"',
        "X-Content-Type-Options": "nosniff",
    }
    if row["storage_mode"] == "telegram-bot-api" and not row["disk_object_key"]:
        pool = pool_from_settings()
        meta = db.execute(
            "SELECT telegram_file_id FROM telegram_metadata WHERE file_id = ?",
            (file_id,),
        ).fetchone()
        if pool is None or meta is None:
            raise HTTPException(status_code=404, detail="File payload not found on server.")
        try:
            client, context, payload = await pool.open_stream(meta["telegram_file_id"])
        except TelegramError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        record(db, user["id"], "download", row["name"], "Retrieved via Telegram Bot API")
        db.commit()

        async def chunks():
            try:
                async for chunk in payload.aiter_bytes():
                    yield chunk
            finally:
                await context.__aexit__(None, None, None)
                await client.aclose()

        return StreamingResponse(chunks(), media_type=row["mime_type"], headers=headers)
    if not row["disk_object_key"]:
        raise HTTPException(status_code=404, detail="File payload not found on server.")
    try:
        path = object_path(OBJECTS, row["disk_object_key"])
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid file object reference.") from exc
    if not path.exists():
        raise HTTPException(status_code=404, detail="Stored object bytes missing.")
    if inline != "1":
        record(db, user["id"], "download", row["name"], "Authenticated download stream")
        db.commit()
    return FileResponse(path, media_type=row["mime_type"], headers=headers)


@router.patch("/{file_id}/move")
def move_file(
    file_id: str,
    body: MoveIn,
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, FileOut]:
    owned_file(db, file_id, user["id"])
    if body.folderId is not None:
        folder = db.execute(
            "SELECT id FROM folders WHERE id = ? AND owner_id = ?",
            (body.folderId, user["id"]),
        ).fetchone()
        if folder is None:
            raise HTTPException(status_code=404, detail="Folder not found.")
    db.execute(
        "UPDATE files SET folder_id = ?, is_orphan = 0 WHERE id = ?",
        (body.folderId, file_id),
    )
    db.commit()
    row = db.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
    return {"file": public_file(db, row)}


@router.delete("/{file_id}")
def delete_file(
    file_id: str,
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, object]:
    row = owned_file(db, file_id, user["id"])
    if row["disk_object_key"]:
        try:
            path = object_path(OBJECTS, row["disk_object_key"])
        except ValueError:
            path = None
        if path is not None and path.exists():
            path.unlink()
    db.execute("DELETE FROM telegram_metadata WHERE file_id = ?", (file_id,))
    db.execute("DELETE FROM files WHERE id = ?", (file_id,))
    record(db, user["id"], "delete", row["name"], "Metadata record removed from index")
    db.commit()
    return {"ok": True, "id": file_id}
