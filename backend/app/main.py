import os
import sqlite3
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from app.core.config import settings
from app.db import connect
from app.routers import admin, auth, dashboard, files, folders

db: sqlite3.Connection


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    global db
    db = connect(settings.sqlite_path)
    from app.services import runtime

    # Saved settings win over .env. Without SECRET_KEY the key lives in SQLite,
    # so a restart no longer signs everyone out.
    runtime.load(db)
    from app.scheduler import start, stop
    from app.services.queue import start as start_queue
    from app.services.queue import stop as stop_queue

    start()
    start_queue(db)
    yield
    await stop_queue()
    stop()
    db.close()


app = FastAPI(title="Telegram Drive", version="0.2.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth.router)
app.include_router(folders.router)
app.include_router(files.router)
app.include_router(dashboard.router)
app.include_router(admin.router)


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException) -> JSONResponse:
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed"
    return JSONResponse(status_code=exc.status_code, content={"error": detail})


def serve_web(target: FastAPI, web_dir: Path) -> None:
    """Serve the built web app from this process, so one port runs everything.

    Hashed files under /assets never change, so browsers may keep them for a year.
    Every other path that is not a real file gets the app shell, and the router
    in the browser picks the page.
    """
    root = web_dir.resolve()
    shell = root / "_shell.html"
    if not shell.is_file():
        shell = root / "index.html"

    @target.get("/{path:path}", include_in_schema=False)
    async def web(path: str) -> FileResponse:
        if path.startswith("api/") or path == "api":
            raise HTTPException(status_code=404, detail="Not found")
        target = (root / path).resolve()
        if path and target.is_file() and target.is_relative_to(root):
            cache = "public, max-age=31536000, immutable" if path.startswith("assets/") else "no-cache"
            return FileResponse(target, headers={"Cache-Control": cache})
        return FileResponse(shell, headers={"Cache-Control": "no-cache"})


if settings.web_dir and Path(settings.web_dir).is_dir():
    serve_web(app, Path(settings.web_dir))


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    # One worker. APScheduler starts in this process, so a second worker runs the job twice.
    host = os.environ.get("HOST", "0.0.0.0")
    uvicorn.run(
        "app.main:app", host=host, port=port, reload=False, workers=1, proxy_headers=True,
        forwarded_allow_ips="*",
    )


if __name__ == "__main__":
    main()
