from datetime import UTC, datetime

import httpx

from app.core.config import settings


class TelegramError(RuntimeError):
    pass


class TelegramPool:
    """Round-robin over the configured bot tokens.

    One token is the common case. Extra tokens exist so a later worker can
    spread sendDocument calls when Telegram starts returning 429s.
    """

    def __init__(self, tokens: list[str], chat_id: str) -> None:
        self.tokens = tokens
        self.chat_id = chat_id
        self._cursor = 0

    def next_token(self) -> str:
        token = self.tokens[self._cursor % len(self.tokens)]
        self._cursor += 1
        return token

    async def _post_document(self, client: httpx.AsyncClient, token: str, data: bytes, name: str, mime: str) -> httpx.Response:
        return await client.post(
            f"https://api.telegram.org/bot{token}/sendDocument",
            data={"chat_id": self.chat_id},
            files={"document": (name, data, mime or "application/octet-stream")},
        )

    async def send_document(self, data: bytes, name: str, mime: str) -> dict[str, str | int]:
        async with httpx.AsyncClient(timeout=120) as client:
            token = self.next_token()
            response = await self._post_document(client, token, data, name, mime)
            if response.status_code == 429 and len(self.tokens) > 1:
                response = await self._post_document(client, self.next_token(), data, name, mime)
        if response.status_code >= 400:
            raise TelegramError(f"Telegram Bot API relay returned {response.status_code}")
        body = response.json()
        result = body.get("result") or {}
        document = result.get("document") or {}
        file_id = document.get("file_id")
        message_id = result.get("message_id")
        if not body.get("ok") or not file_id or not isinstance(message_id, int):
            raise TelegramError("Unexpected response from Telegram Bot API")
        return {
            "telegram_file_id": file_id,
            "file_unique_id": document.get("file_unique_id") or file_id,
            "message_id": message_id,
            "channel_ref": f"channel:{self.chat_id[:6]}***",
        }

    async def file_path(self, telegram_file_id: str) -> tuple[str, str]:
        """Resolve a file path. A 429 tries the next token once, then fails."""
        last_status = 0
        async with httpx.AsyncClient(timeout=60) as client:
            for attempt in range(2):
                token = self.next_token()
                meta = await client.get(
                    f"https://api.telegram.org/bot{token}/getFile",
                    params={"file_id": telegram_file_id},
                )
                last_status = meta.status_code
                if meta.status_code == 429:
                    if attempt == 0 and len(self.tokens) > 1:
                        continue
                    raise TelegramError("Telegram Bot API returned 429")
                body = meta.json()
                path = (body.get("result") or {}).get("file_path")
                if body.get("ok") and path:
                    return token, path
                break
        if last_status >= 400:
            raise TelegramError(f"Telegram Bot API returned {last_status}")
        raise TelegramError("Unable to locate file on Telegram storage")

    async def open_stream(self, telegram_file_id: str) -> tuple[httpx.AsyncClient, object, httpx.Response]:
        """Open the file download. The caller closes the context, then the client."""
        token, path = await self.file_path(telegram_file_id)
        client = httpx.AsyncClient(timeout=120)
        context = client.stream("GET", f"https://api.telegram.org/file/bot{token}/{path}")
        try:
            payload = await context.__aenter__()
        except Exception:
            await client.aclose()
            raise
        if payload.status_code >= 400:
            await context.__aexit__(None, None, None)
            await client.aclose()
            raise TelegramError("Failed to stream file bytes from Telegram")
        return client, context, payload

    async def recent_documents(self, limit: int = 100) -> list[dict[str, str | int]]:
        """Documents in the storage chat that a bot can see.

        Bots only receive getUpdates while nobody else is calling it for that
        token. A busy bot returns an empty page rather than another process's queue.
        """
        found: list[dict[str, str | int]] = []
        seen: set[str] = set()
        async with httpx.AsyncClient(timeout=60) as client:
            for token in self.tokens:
                offset = 0
                for _ in range(10):
                    response = await client.get(
                        f"https://api.telegram.org/bot{token}/getUpdates",
                        params={"offset": offset, "limit": min(limit, 100), "timeout": 0},
                    )
                    body = response.json()
                    if not body.get("ok"):
                        break
                    updates = body.get("result") or []
                    if not updates:
                        break
                    for update in updates:
                        offset = max(offset, int(update["update_id"]) + 1)
                        message = update.get("channel_post") or update.get("message") or {}
                        chat = message.get("chat") or {}
                        if str(chat.get("id", "")) != str(self.chat_id):
                            continue
                        document = message.get("document")
                        if not document or not document.get("file_unique_id"):
                            continue
                        unique = document["file_unique_id"]
                        if unique in seen:
                            continue
                        seen.add(unique)
                        found.append({
                            "message_id": int(message["message_id"]),
                            "telegram_file_id": document["file_id"],
                            "file_unique_id": unique,
                            "name": document.get("file_name") or "untitled-file",
                            "mime": document.get("mime_type") or "application/octet-stream",
                            "size": int(document.get("file_size") or 0),
                        })
        return found


def pool_from_settings() -> TelegramPool | None:
    if not settings.telegram_configured:
        return None
    return TelegramPool(settings.tokens, settings.storage_chat_id.strip())


API = "https://api.telegram.org"


def bot_id(token: str) -> str:
    """The part before the colon is the bot's public numeric ID."""
    return token.split(":", 1)[0]


def mask(token: str) -> str:
    head, _, tail = token.partition(":")
    return f"{head}:…{tail[-4:]}" if tail else "…"


def _error(body: dict, status: int) -> str:
    return str(body.get("description") or f"Telegram returned {status}")


async def get_me(token: str) -> dict[str, object]:
    """Check a token. Returns the bot's id, username, and name."""
    async with httpx.AsyncClient(timeout=20) as client:
        try:
            response = await client.get(f"{API}/bot{token}/getMe")
        except httpx.HTTPError as exc:
            raise TelegramError(f"Could not reach Telegram: {exc.__class__.__name__}") from exc
    body = response.json() if response.content else {}
    if response.status_code == 401 or response.status_code == 404:
        raise TelegramError("Telegram rejected this token. Copy it again from @BotFather.")
    if not body.get("ok"):
        raise TelegramError(_error(body, response.status_code))
    result = body["result"]
    return {"id": str(result["id"]), "username": result.get("username") or "", "name": result.get("first_name") or ""}


async def check_chat(token: str, chat_id: str) -> dict[str, object]:
    """Can this bot see the chat and post files into it?"""
    async with httpx.AsyncClient(timeout=20) as client:
        try:
            chat = await client.get(f"{API}/bot{token}/getChat", params={"chat_id": chat_id})
            chat_body = chat.json()
            if not chat_body.get("ok"):
                return {"ok": False, "error": _hint(_error(chat_body, chat.status_code))}
            member = await client.get(
                f"{API}/bot{token}/getChatMember",
                params={"chat_id": chat_id, "user_id": bot_id(token)},
            )
            member_body = member.json()
        except httpx.HTTPError as exc:
            return {"ok": False, "error": f"Could not reach Telegram: {exc.__class__.__name__}"}
    info = chat_body["result"]
    title = info.get("title") or info.get("username") or info.get("first_name") or chat_id
    kind = info.get("type") or ""
    status = (member_body.get("result") or {}).get("status", "")
    can_post = (member_body.get("result") or {}).get("can_post_messages")
    if kind == "channel":
        ok = status == "creator" or (status == "administrator" and can_post is not False)
        error = None if ok else "Make the bot an admin of the channel with permission to post messages."
    else:
        ok = status in ("creator", "administrator", "member")
        error = None if ok else "Add the bot to this group first."
    return {"ok": ok, "title": title, "type": kind, "status": status, "error": error}


def _hint(message: str) -> str:
    if "chat not found" in message.lower():
        return "Chat not found. Add the bot to the channel first, and use the numeric ID that starts with -100."
    return message


async def send_probe(token: str, chat_id: str) -> dict[str, object]:
    """Post a tiny file, then delete it. Proves uploads will work end to end."""
    stamp = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S UTC")
    async with httpx.AsyncClient(timeout=60) as client:
        try:
            response = await client.post(
                f"{API}/bot{token}/sendDocument",
                data={"chat_id": chat_id, "disable_notification": "true"},
                files={"document": ("drive-connection-test.txt", f"Drive connection test, {stamp}\n".encode(), "text/plain")},
            )
            body = response.json()
            if not body.get("ok"):
                return {"ok": False, "error": _hint(_error(body, response.status_code))}
            message_id = body["result"]["message_id"]
            await client.post(f"{API}/bot{token}/deleteMessage", data={"chat_id": chat_id, "message_id": message_id})
        except httpx.HTTPError as exc:
            return {"ok": False, "error": f"Could not reach Telegram: {exc.__class__.__name__}"}
    return {"ok": True, "messageId": message_id}


async def recent_chats(token: str) -> list[dict[str, str]]:
    """Chats this bot has been added to or seen posts in, newest first.

    Reads pending updates without confirming them, so the channel import still
    sees the same documents later.
    """
    async with httpx.AsyncClient(timeout=20) as client:
        try:
            response = await client.get(
                f"{API}/bot{token}/getUpdates",
                params={"limit": 100, "timeout": 0, "allowed_updates": '["my_chat_member","channel_post","message"]'},
            )
        except httpx.HTTPError as exc:
            raise TelegramError(f"Could not reach Telegram: {exc.__class__.__name__}") from exc
    body = response.json()
    if not body.get("ok"):
        raise TelegramError(_error(body, response.status_code))
    found: dict[str, dict[str, str]] = {}
    for update in reversed(body.get("result") or []):
        for key in ("my_chat_member", "channel_post", "message"):
            chat = (update.get(key) or {}).get("chat")
            if not chat or chat.get("type") == "private":
                continue
            chat_id = str(chat["id"])
            if chat_id not in found:
                found[chat_id] = {"id": chat_id, "title": chat.get("title") or chat.get("username") or chat_id, "type": chat.get("type") or ""}
    return list(found.values())
