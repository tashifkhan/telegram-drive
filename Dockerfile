# syntax=docker/dockerfile:1.7
# One image, one process. FastAPI serves the API and the built web app on one port.

# ── web: build the TanStack Start app as a static SPA ──
FROM oven/bun:1.4.5 AS web
WORKDIR /web
COPY web/package.json web/bun.lock ./
RUN bun install --frozen-lockfile
COPY web/ ./
RUN bun run build

# ── api: Python deps in a venv that the runtime image copies ──
FROM python:3.12-slim AS api
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/opt/venv UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock backend/README.md ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-dev --no-install-project
COPY backend/app ./app
RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-dev --no-editable

# ── runtime ──
FROM python:3.12-slim
LABEL org.opencontainers.image.title="Telegram Drive" \
      org.opencontainers.image.source="https://github.com/tashifkhan/telegram-drive"
RUN useradd --uid 1000 --create-home --shell /usr/sbin/nologin drive \
 && mkdir -p /data && chown drive:drive /data
COPY --from=api /opt/venv /opt/venv
COPY --from=web /web/dist/client /app/web
ENV PATH=/opt/venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PORT=8080 \
    WEB_DIR=/app/web \
    DATABASE_URL=sqlite:////data/tgdrive.db \
    CORS_ORIGINS=
WORKDIR /data
USER drive
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import os,urllib.request;urllib.request.urlopen(f'http://127.0.0.1:{os.environ[\"PORT\"]}/api/health',timeout=4)"
CMD ["telegram-drive"]
