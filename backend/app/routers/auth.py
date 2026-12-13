import re
import sqlite3
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException

from app.core.config import settings
from app.core.security import hash_password, issue_token, verify_password
from app.db import get_conn
from app.deps import current_user
from app.schemas import LoginIn, RegisterIn, SessionOut, UserOut
from app.services.catalog import clear_breadcrumb_cache

router = APIRouter(prefix="/api/auth", tags=["auth"])
EMAIL = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
DEFAULT_FOLDERS = ("Documents", "Images", "Archives", "Code & Data")


def public_user(row: sqlite3.Row) -> UserOut:
    return UserOut(
        id=row["id"],
        fullName=row["full_name"],
        email=row["email"],
        createdAt=row["created_at"],
        role="admin" if row["is_admin"] else "user",
    )


def record(db: sqlite3.Connection, user_id: str, action: str, target: str, detail: str) -> None:
    db.execute(
        """INSERT INTO activities (id, user_id, action, target_name, detail, timestamp)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (str(uuid.uuid4()), user_id, action, target, detail, datetime.now(UTC).isoformat()),
    )


@router.post("/register", status_code=201, response_model=SessionOut)
def register(body: RegisterIn, db: sqlite3.Connection = Depends(get_conn)) -> SessionOut:
    email = body.email.strip().lower()
    if not EMAIL.match(email):
        raise HTTPException(status_code=400, detail="Please provide a valid email address.")
    first = db.execute("SELECT 1 FROM users LIMIT 1").fetchone() is None
    if not first and not settings.allow_signups:
        raise HTTPException(status_code=403, detail="New accounts are turned off. Ask the drive's admin to add you.")
    if db.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
        raise HTTPException(status_code=409, detail="An account with this email address already exists.")
    salt, digest = hash_password(body.password)
    user_id = str(uuid.uuid4())
    created = datetime.now(UTC).isoformat()
    db.execute(
        """INSERT INTO users (id, full_name, email, password_salt, password_hash, created_at, is_admin)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (user_id, body.fullName.strip(), email, salt, digest, created, 1 if first else 0),
    )
    for name in DEFAULT_FOLDERS:
        db.execute(
            """INSERT INTO folders (id, owner_id, name, parent_id, created_at)
               VALUES (?, ?, ?, NULL, ?)""",
            (str(uuid.uuid4()), user_id, name, created),
        )
    record(db, user_id, "register", email, "Account registered and default folders initialized")
    db.commit()
    clear_breadcrumb_cache()
    row = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return SessionOut(token=issue_token(user_id), user=public_user(row))


@router.post("/login", response_model=SessionOut)
def login(body: LoginIn, db: sqlite3.Connection = Depends(get_conn)) -> SessionOut:
    email = body.email.strip().lower()
    row = db.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if row is None or not verify_password(body.password, row["password_salt"], row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    record(db, row["id"], "login", email, "Authenticated session started")
    db.commit()
    return SessionOut(token=issue_token(row["id"]), user=public_user(row))


@router.post("/logout")
def logout(_: sqlite3.Row = Depends(current_user)) -> dict[str, bool]:
    return {"ok": True}


@router.get("/me")
def me(user: sqlite3.Row = Depends(current_user)) -> dict[str, UserOut]:
    return {"user": public_user(user)}
