import hashlib
import os
import re
from pathlib import Path

CATEGORIES = {
    "Images": {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"},
    "Documents": {".pdf", ".doc", ".docx", ".txt", ".md", ".rtf"},
    "Archives": {".zip", ".tar", ".gz", ".7z", ".rar"},
    "Code & Data": {
        ".py", ".ts", ".tsx", ".js", ".json", ".csv", ".sql", ".yaml", ".yml", ".html", ".css",
    },
    "Media": {".mp4", ".mp3", ".wav", ".webm", ".mkv"},
}


def sanitize_name(raw: str) -> str:
    base = Path(raw).name
    cleaned = re.sub(r'[\r\n\0<>:"/\\|?*]+', "_", base).strip()
    return (cleaned[:180] or "untitled-file")


def classify(mime: str, name: str) -> str:
    ext = Path(name).suffix.lower()
    mime = mime or ""
    if mime.startswith("image/") or ext in CATEGORIES["Images"]:
        return "Images"
    if mime == "application/pdf" or "word" in mime or "document" in mime or ext in CATEGORIES["Documents"]:
        return "Documents"
    if any(part in mime for part in ("zip", "tar", "gzip")) or ext in CATEGORIES["Archives"]:
        return "Archives"
    if mime.startswith("text/") or any(part in mime for part in ("json", "javascript", "csv")) or ext in CATEGORIES["Code & Data"]:
        return "Code & Data"
    if mime.startswith(("video/", "audio/")) or ext in CATEGORIES["Media"]:
        return "Media"
    return "Other"


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def object_path(root: Path, key: str) -> Path:
    if not re.fullmatch(r"[A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?", key):
        raise ValueError("Invalid object key")
    path = (root / key).resolve()
    if not str(path).startswith(str(root.resolve()) + os.sep):
        raise ValueError("Path escapes object storage root")
    return path
