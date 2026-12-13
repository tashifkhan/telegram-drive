import sqlite3
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends

from app.core.config import settings
from app.db import get_conn
from app.deps import current_user
from app.routers.files import public_file
from app.schemas import ActivityOut
from app.services.search import search_files

router = APIRouter(prefix="/api", tags=["dashboard"])
CATEGORIES = ("Documents", "Images", "Archives", "Code & Data", "Media", "Other")


@router.get("/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "telegramConfigured": settings.telegram_configured,
        "botCount": len(settings.tokens),
        "architecture": "FastAPI + SQLite virtual file system, Telegram Bot API storage",
        "importScheduled": bool(settings.import_schedule.strip()),
        "signupsOpen": settings.allow_signups,
    }


@router.get("/search")
def search(
    q: str = "",
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, list]:
    rows = search_files(db, user["id"], q)
    return {"files": [public_file(db, row) for row in rows]}


@router.get("/dashboard/stats")
def stats(
    user: sqlite3.Row = Depends(current_user),
    db: sqlite3.Connection = Depends(get_conn),
) -> dict[str, object]:
    files = db.execute("SELECT * FROM files WHERE owner_id = ?", (user["id"],)).fetchall()
    folder_count = db.execute(
        "SELECT COUNT(*) AS n FROM folders WHERE owner_id = ?",
        (user["id"],),
    ).fetchone()["n"]
    total = len(files)
    total_bytes = sum(row["size_bytes"] for row in files)
    breakdown = []
    for category in CATEGORIES:
        matching = [row for row in files if row["category"] == category]
        cat_bytes = sum(row["size_bytes"] for row in matching)
        breakdown.append({
            "category": category,
            "count": len(matching),
            "totalBytes": cat_bytes,
            "sharePercent": round(len(matching) / total * 1000) / 10 if total else 0,
        })
    days = []
    for offset in range(6, -1, -1):
        day = (datetime.now(UTC) - timedelta(days=offset)).date().isoformat()
        day_files = [row for row in files if row["uploaded_at"][:10] == day]
        downloads = db.execute(
            """SELECT COUNT(*) AS n FROM activities
               WHERE user_id = ? AND action = 'download' AND substr(timestamp, 1, 10) = ?""",
            (user["id"], day),
        ).fetchone()["n"]
        day_bytes = sum(row["size_bytes"] for row in day_files)
        days.append({
            "date": day,
            "uploads": len(day_files),
            "downloads": downloads,
            "totalMB": round(day_bytes / (1024 * 1024) * 100) / 100,
        })
    buckets = (
        ("< 100 KB", 0, 100 * 1024),
        ("100 KB – 1 MB", 100 * 1024, 1024 * 1024),
        ("1 MB – 10 MB", 1024 * 1024, 10 * 1024 * 1024),
        ("> 10 MB", 10 * 1024 * 1024, None),
    )
    distribution = []
    for label, low, high in buckets:
        matching = [
            row for row in files
            if row["size_bytes"] >= low and (high is None or row["size_bytes"] < high)
        ]
        distribution.append({
            "bucket": label,
            "minBytes": low,
            "maxBytes": high,
            "count": len(matching),
            "totalBytes": sum(row["size_bytes"] for row in matching),
        })
    recent = db.execute(
        "SELECT * FROM files WHERE owner_id = ? ORDER BY uploaded_at DESC LIMIT 6",
        (user["id"],),
    ).fetchall()
    activity = db.execute(
        "SELECT * FROM activities WHERE user_id = ? ORDER BY timestamp DESC LIMIT 14",
        (user["id"],),
    ).fetchall()
    return {
        "mode": "live-server",
        "totalFiles": total,
        "totalBytes": total_bytes,
        "folderCount": folder_count,
        "orphanCount": sum(1 for row in files if row["is_orphan"]),
        "importSchedule": settings.import_schedule,
        "categoryBreakdown": breakdown,
        "uploadActivityByDate": days,
        "sizeDistribution": distribution,
        "recentFiles": [public_file(db, row) for row in recent],
        "recentActivity": [
            ActivityOut(
                id=row["id"],
                userId=row["user_id"],
                action=row["action"],
                targetName=row["target_name"],
                detail=row["detail"],
                timestamp=row["timestamp"],
            )
            for row in activity
        ],
    }
