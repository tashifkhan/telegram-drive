import sqlite3
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException

from app.db import get_conn
from app.deps import current_user
from app.routers.auth import record
from app.schemas import FolderIn, FolderOut
from app.services.catalog import breadcrumb, clear_breadcrumb_cache

router = APIRouter(prefix="/api/folders", tags=["folders"])


def public_folder(row: sqlite3.Row) -> FolderOut:
    return FolderOut(
        id=row["id"],
        userId=row["owner_id"],
        name=row["name"],
        parentId=row["parent_id"],
        createdAt=row["created_at"],
    )


def owned_folder(db: sqlite3.Connection, folder_id: str, owner_id: str) -> sqlite3.Row:
    row = db.execute(
        "SELECT * FROM folders WHERE id = ? AND owner_id = ?",
        (folder_id, owner_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Folder not found.")
    return row


@router.get("")
def list_folders(
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, list[FolderOut]]:
    rows = db.execute(
        "SELECT * FROM folders WHERE owner_id = ? ORDER BY name",
        (user["id"],),
    ).fetchall()
    return {"folders": [public_folder(row) for row in rows]}


@router.get("/{folder_id}")
def folder_contents(
    folder_id: str,
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, object]:
    folder = owned_folder(db, folder_id, user["id"])
    children = db.execute(
        "SELECT * FROM folders WHERE owner_id = ? AND parent_id = ? ORDER BY name",
        (user["id"], folder_id),
    ).fetchall()
    files = db.execute(
        "SELECT id, name, size_bytes, mime_type, uploaded_at FROM files WHERE owner_id = ? AND folder_id = ?",
        (user["id"], folder_id),
    ).fetchall()
    return {
        "folder": public_folder(folder),
        "breadcrumb": list(breadcrumb(db, user["id"], folder_id)),
        "folders": [public_folder(row) for row in children],
        "files": [dict(row) for row in files],
    }


@router.post("", status_code=201)
def create_folder(
    body: FolderIn,
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, FolderOut]:
    name = body.name.strip()
    parent_id = body.parentId
    if parent_id is not None:
        owned_folder(db, parent_id, user["id"])
    existing = db.execute(
        """SELECT 1 FROM folders
           WHERE owner_id = ? AND name = ? COLLATE NOCASE
             AND parent_id IS ?""",
        (user["id"], name, parent_id),
    ).fetchone()
    if existing:
        raise HTTPException(status_code=409, detail="A folder with that name already exists.")
    folder_id = str(uuid.uuid4())
    created = datetime.now(UTC).isoformat()
    db.execute(
        """INSERT INTO folders (id, owner_id, name, parent_id, created_at)
           VALUES (?, ?, ?, ?, ?)""",
        (folder_id, user["id"], name, parent_id, created),
    )
    record(db, user["id"], "folder_created", name, "Logical folder created")
    db.commit()
    clear_breadcrumb_cache()
    row = db.execute("SELECT * FROM folders WHERE id = ?", (folder_id,)).fetchone()
    return {"folder": public_folder(row)}
