# Telegram Drive

## Project Overview

A self-hosted file drive. The browser talks to one FastAPI process. That process stores the catalogue in a SQLite file and the bytes in a private Telegram chat, through the Bot API.

The earlier draft of this document specified Postgres, Redis, Celery, Meilisearch, a Pyrogram daemon, and Docker Compose. That is the wrong shape for a box one person runs. Those services sit in memory whether or not a file is moving. This plan keeps one Python process and one database file.

## Self-hosting

```bash
curl -fsSL https://raw.githubusercontent.com/tashifkhan/telegram-drive/main/install.sh | bash
```

Or from a checkout, `./install.sh`. The installer asks where to put the app, whether to run it in Docker or from source, which port to use, and who can reach it. Then it builds the app and runs `tgdrive setup`, which creates the admin account and connects Telegram: it checks the bot token with Telegram, finds the channel the bot was added to, and sends a test file. Every answer can be changed later under Settings in the web app.

Docker is the default. One container runs FastAPI, which also serves the built web app, on one port. Everything it keeps is in `./data`: the SQLite file plus any files not yet moved to Telegram.

```bash
docker compose up -d                           # without the installer
docker compose run --rm drive tgdrive setup    # first-run questions
```

After installing, `./drive` manages it:

| Command | What it does |
| :--- | :--- |
| `./drive status` | Is the server up, can the bot post, how many files |
| `./drive logs` | Follow the server log |
| `./drive setup` | Ask the setup questions again, then restart |
| `./drive update` | `git pull`, rebuild, restart |
| `./drive backup` | Copy the database to `backups/` while it runs |
| `./drive users`, `create-user`, `reset-password`, `promote` | Accounts |

For an unattended install, pass `--yes` and set `TGDRIVE_ADMIN_EMAIL`, `TGDRIVE_ADMIN_PASSWORD`, and optionally `TGDRIVE_BOT_TOKEN` and `TGDRIVE_CHAT_ID`. `./install.sh --help` lists the flags.

On macOS with Colima, install somewhere under your home folder. Colima only shares that folder with containers.

## System Architecture

```mermaid
graph LR
    Browser[Next.js] -->|HTTPS /api| API[FastAPI]
    API --> DB[(SQLite file)]
    API -->|sendDocument / getFile| TG[Telegram Bot API]
    API -.->|only if no bot token| Disk[data/objects]
```

FastAPI awaits Telegram with httpx. Other requests keep running while one upload waits on the network. A second process is not required for that.

### What each part does

1. **FastAPI.** Auth, folders, uploads, downloads, search, stats. One process, port 8000.
2. **SQLite.** Users, nested folders, files, Telegram pointers, activity. File at `data/tgdrive.db`. Foreign keys on. No separate database server.
3. **Telegram Bot API.** Where the bytes go when `BOT_TOKENS` and `STORAGE_CHAT_ID` are set. Tokens rotate per upload. The browser never sees them.
4. **Local objects.** Fallback directory when no token is configured. Same catalogue row, `storage_mode = local-relay`.

### Explicitly not in this deploy

Postgres, Redis, Celery, Meilisearch, NATS, and a long-polling sync daemon. NATS plus FastStream is a smaller broker than Celery plus Redis, and it is still a broker for a job the API process can do itself. Revisit a queue only when an upload must survive this process dying mid-request.

---

## Database Schema Design

The database schema is designed to separate the **logical** file existence from its **physical** location.

### Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ FILES : owns
    USERS ||--o{ FOLDERS : owns
    
    FOLDERS {
        text id PK
        text name
        text parent_id FK "NULL at the root"
        text owner_id FK
    }
    
    FILES {
        uuid id PK
        string name
        bigint size
        string mime_type
        boolean is_orphan "True if unsorted"
        uuid folder_id FK
        uuid owner_id FK
        timestamp created_at
    }
    
    TELEGRAM_METADATA {
        uuid id PK
        bigint message_id
        bigint channel_id
        string file_unique_id "Deduplication Key"
        uuid file_id FK
    }

    FOLDERS ||--o{ FOLDERS : hierarchy
    FOLDERS ||--o{ FILES : contains
    FILES ||--|| TELEGRAM_METADATA : maps_to

```

### Key Design Decisions

* **Parent pointer, not ltree.** A personal tree is shallow. `parent_id` plus an index answers "what is in this folder." Listing every descendant can be a short walk later, without a Postgres extension.
* **Orphan flag.** `is_orphan` stays on `files` so a future import can drop unsorted channel messages into the catalogue. Nothing listens to the channel yet. `PATCH /api/files/{id}/move` clears the flag.
* **Two tables.** `files` is the thing the user sees. `telegram_metadata` is the message that holds the bytes. Splitting a large file across messages later does not rename the file.

---

## Technical Stack

* **Language**: Python 3.12
* **API**: FastAPI, uvicorn, httpx
* **Database**: SQLite, used through the standard library. No ORM.
* **Passwords**: scrypt. Session token is HMAC-SHA256, secret from `SECRET_KEY`.
* **Bytes**: Telegram Bot API. Local files only when no token is set.
* **Frontend**: Next.js. The browser calls `/api` on the Next origin. `next.config.ts` proxies that to `API_ORIGIN` (default `http://127.0.0.1:8000`). Set `NEXT_PUBLIC_API_BASE_URL` only if the browser must call the API host directly.
* **Search**: SQLite FTS5 on file name and category, porter tokenizer, limited to the signed-in user. Prefix match, ranked with `bm25`.
* **Cache**: none as a service. The catalogue is a local SQLite file. A Redis in front of it would copy rows the process can read itself. The few repeated lookups live in the API process: an `lru_cache` for folder breadcrumbs, and the bot-token rotation counter. Downloaded file bytes are not cached. They are the user's files, and holding them in RAM duplicates Telegram.

The upload queue and the search index live in the same SQLite file. No Meilisearch, no Redis, no broker. No container is required to run it.

Two libraries sit next to FastAPI without adding a service:

* **Typer** for the CLI. Same role as Django's `manage.py`: `tgdrive import-channel`, `tgdrive create-user`, `tgdrive files`. It imports the app's own functions and exits. It does not stay running.
* **APScheduler** (`AsyncIOScheduler`) inside the FastAPI lifespan, for the one or two jobs worth repeating. Job rows go in the same SQLite file. `max_instances=1` and `coalesce=True`, so a missed run becomes one run, not a pile.

Run uvicorn with one worker. APScheduler starts once per process, so `--workers 2` runs every job twice. If that ever changes, the job has to take a SQLite lock before doing work. Until then, one worker is the rule.

---

## Roadmap

Three phases. The first is in the repo. The other two stay inside the same process until a measurement says otherwise.

### Phase 1: One process, done

Already implemented and covered by `backend/tests/test_api.py`.

1. Register, login, bearer auth, four default folders.
2. Nested folders via `parent_id`. Contents at `GET /api/folders/{id}`.
3. Upload to Telegram or `data/objects/`. SHA-256 dedup per user. 25 MB, 10 files.
4. Download through the API. The bot token stays on the server.
5. Orphan list and move. Search. Dashboard stats.
6. Next.js home page talks to those routes. The old mock browser is no longer the index page.

### Phase 2: Commands and one schedule

Implemented. Typer is how a human runs a job. APScheduler is how the same function runs while the API is up.

1. `tgdrive import-channel`. Read recent documents from the storage chat, skip any `file_unique_id` already in `telegram_metadata`, insert the rest as `is_orphan`. The same function is what the scheduler calls.
2. `tgdrive create-user` and `tgdrive files` for the operations that should not need the browser.
3. Scheduler starts in the FastAPI lifespan and shuts down with it. First job: import the channel daily, behind a setting that defaults off.
4. Record each run in SQLite (started, finished, error) so the CLI can print the last one.
5. Stream the Telegram download to the response instead of reading it into a `bytes` object. On HTTP 429, try the next token once, then fail.
6. Require `SECRET_KEY` when `PORT` is set, so a public boot cannot mint a secret that dies on restart.

The import is not a resident Pyrogram session. It runs, writes orphans, and returns. Cron on the host can call `tgdrive import-channel` instead of APScheduler if the API is not always on. Do not run both.

### Phase 3: Only if a real limit shows up

Each item needs a reason. "The paper had it" is not a reason.

1. **A queue.** Consider FastStream on NATS JetStream only when an upload must outlive the API process. Until then it is an extra server for a call httpx already awaits. APScheduler does not change that test.
2. **Postgres.** Consider it when two machines must share the catalogue. A second machine is also the point where the in-process scheduler has to go, because both would fire.
3. **Another search engine.** Consider it when `LIKE` on the owner's filenames is slow. A personal catalogue will not get there.
4. **Range requests.** After streaming works, and only if video playback needs seeking.

Search and the upload queue are in this process. FTS5 indexes `files.name` and `files.category`. A Telegram upload is written to disk, indexed, and returned immediately. A task in the API process then calls `sendDocument`, writes `telegram_metadata`, and deletes the local copy. Three failures leave the job as `error` and the bytes on disk. Downloads serve the local copy until that send finishes.

---

## Deployment

Python 3.12, uv, and a bot that can post into the storage chat. A 512 MB box is enough, because the only long-lived state is the API process and a file.

```bash
cd backend
cp .env.example .env   # set SECRET_KEY, BOT_TOKENS, STORAGE_CHAT_ID
uv sync
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```

The frontend is separate:

```bash
cd frontend
bun install
bun run build
bun run start
```

| Process | Port | Holds |
| --- | --- | --- |
| `uvicorn app.main:app` | 8000 | API, SQLite, in-flight uploads, the scheduler. One worker. |
| `next start` | 3000 | The UI. Optional. The API is usable without it. |
| `tgdrive …` | none | A Typer command. Starts, uses the same SQLite file, exits. |

There is no worker, no broker, and no database server to supervise. The CLI is not a service.

## Security

1. Every route except register, login, and health requires the bearer token.
2. Queries include `owner_id`. A guessed file id from another account returns 404.
3. Bot tokens stay in the server environment. Downloads are proxied, not redirected to `api.telegram.org`.
4. The file bytes live on Telegram's servers. Do not upload something you would not put in that chat.
5. Without `BOT_TOKENS`, bytes sit in `data/objects/` on the same disk as the catalogue. Treat that directory as private.
