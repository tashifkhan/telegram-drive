"""The tgdrive command. `tgdrive setup` walks through a new install.

Every command opens the SQLite file directly. Settings written here land in the
same table the Settings page uses. A server that is already running reads them
on its next start, or you can change them live from the web UI.
"""

import asyncio
import re
import sqlite3
from typing import Any

import typer
from rich.console import Console
from rich.panel import Panel
from rich.prompt import Confirm, IntPrompt, Prompt
from rich.table import Table

from app.core.config import settings
from app.db import connect
from app.services import runtime
from app.services.catalog import ensure_user
from app.services.jobs import import_channel
from app.services.telegram import (
    TelegramError,
    check_chat,
    get_me,
    mask,
    recent_chats,
    send_probe,
)

app = typer.Typer(
    help="Telegram Drive admin commands. Start with `tgdrive setup`.",
    no_args_is_help=True,
    rich_markup_mode="rich",
)
out = Console()
err = Console(stderr=True)

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
TELEGRAM_LIMIT_MB = 50
SCHEDULES = [
    ("", "Off"),
    ("0 * * * *", "Every hour"),
    ("0 */6 * * *", "Every 6 hours"),
    ("10 4 * * *", "Every day at 04:10"),
]


def open_db() -> sqlite3.Connection:
    db = connect(settings.sqlite_path)
    runtime.load(db)
    return db


def fail(message: str) -> typer.Exit:
    err.print(f"[red]✗[/] {message}")
    return typer.Exit(1)


def ok(message: str) -> None:
    out.print(f"[green]✓[/] {message}")


def step(number: int, total: int, title: str) -> None:
    out.print()
    out.rule(f"[bold]{number}/{total}  {title}", align="left", style="dim")


def choose(question: str, options: list[str], default: int = 1) -> int:
    """Numbered menu. Returns the 1-based choice."""
    for index, label in enumerate(options, 1):
        out.print(f"  [cyan]{index}[/]  {label}")
    picked = IntPrompt.ask(
        question, choices=[str(i) for i in range(1, len(options) + 1)], default=default,
        show_choices=False,
    )
    return int(picked)


# ── setup ──────────────────────────────────────────────────────────────────


def ask_account(db: sqlite3.Connection, name: str, email: str, password: str) -> None:
    admins = db.execute("SELECT email FROM users WHERE is_admin = 1 ORDER BY created_at").fetchall()
    if admins and not email:
        ok(f"Admin account already exists: [bold]{admins[0]['email']}[/]")
        if not Confirm.ask("Create another account?", default=False):
            return
    elif not admins:
        out.print("This account runs the drive. It can change every setting from the web UI.")

    while not EMAIL.match(email):
        if email:
            err.print("[red]That doesn't look like an email address.[/]")
        email = Prompt.ask("Email").strip().lower()
    if db.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
        ok(f"{email} already has an account")
        return
    while len(name.strip()) < 2:
        name = Prompt.ask("Your name", default=email.split("@")[0])
    while len(password) < 8:
        password = Prompt.ask("Password [dim](8+ characters)[/]", password=True)
        if len(password) < 8:
            err.print("[red]Use at least 8 characters.[/]")
            password = ""
            continue
        if Prompt.ask("Password again", password=True) != password:
            err.print("[red]Those don't match. Try again.[/]")
            password = ""
    row = ensure_user(db, name.strip(), email, password)
    role = "admin" if row["is_admin"] else "member"
    ok(f"Created {row['email']} ({role})")


def ask_token(existing: list[str], given: str) -> str | None:
    """Returns a checked token, or None to keep files on this machine."""
    if given:
        return check_token(given)
    if existing:
        ok(f"Bot already set: {mask(existing[0])}")
        if Confirm.ask("Keep it?", default=True):
            return existing[0]
    out.print(
        Panel.fit(
            "1. Open Telegram and message [bold]@BotFather[/]\n"
            "2. Send [cyan]/newbot[/] and pick a name\n"
            "3. Copy the token it gives you, it looks like [dim]123456:ABC-DEF…[/]",
            title="Make a bot",
            border_style="dim",
        )
    )
    while True:
        token = Prompt.ask("Bot token [dim](leave empty to skip)[/]", password=True, default="",
                           show_default=False).strip()
        if not token:
            return None
        checked = check_token(token)
        if checked:
            return checked


def check_token(token: str) -> str | None:
    with out.status("Asking Telegram about this token…"):
        try:
            bot = asyncio.run(get_me(token))
        except TelegramError as exc:
            err.print(f"[red]✗[/] {exc}")
            return None
    ok(f"Connected to [bold]@{bot['username']}[/]")
    return token


def ask_chat(token: str, current: str, given: str) -> str | None:
    if given:
        return given if verify_chat(token, given) else None
    if current and verify_chat(token, current, quiet=True):
        ok(f"Storage chat already set: {current}")
        if Confirm.ask("Keep it?", default=True):
            return current
    username = asyncio.run(get_me(token))["username"]
    out.print(
        Panel.fit(
            "1. Create a [bold]private channel[/] in Telegram\n"
            f"2. Add [bold]@{username}[/] as an admin that can post messages\n"
            "3. Post any message in the channel so the bot sees it",
            title="Make a storage channel",
            border_style="dim",
        )
    )
    while True:
        picked = choose("What next?", ["Find the channel for me", "Type the chat ID", "Skip for now"])
        if picked == 3:
            return None
        if picked == 2:
            chat_id = Prompt.ask("Chat ID [dim](starts with -100)[/]").strip()
        else:
            chat_id = find_chat(token)
            if not chat_id:
                continue
        if verify_chat(token, chat_id):
            return chat_id


def find_chat(token: str) -> str | None:
    with out.status("Looking for channels the bot was added to…"):
        try:
            chats = asyncio.run(recent_chats(token))
        except TelegramError as exc:
            err.print(f"[red]✗[/] {exc}")
            return None
    if not chats:
        err.print("[yellow]No channels yet.[/] Post a message in the channel, then try again.")
        return None
    labels = [f"{chat['title']} [dim]{chat['type']} · {chat['id']}[/]" for chat in chats]
    picked = choose("Which one?", [*labels, "None of these"])
    return None if picked > len(chats) else chats[picked - 1]["id"]


def verify_chat(token: str, chat_id: str, quiet: bool = False) -> bool:
    with out.status("Checking the bot can post there…"):
        result = asyncio.run(check_chat(token, chat_id))
    if result["ok"]:
        if not quiet:
            ok(f"Bot can post in [bold]{result['title']}[/]")
        return True
    if not quiet:
        err.print(f"[red]✗[/] {result['error']}")
    return False


def ask_choice_value(question: str, options: list[tuple[str, str]], current: str) -> str:
    values = [value for value, _ in options]
    default = values.index(current) + 1 if current in values else 1
    picked = choose(question, [label for _, label in options], default=default)
    return options[picked - 1][0]


@app.command()
def setup(
    admin_email: str = typer.Option("", envvar="TGDRIVE_ADMIN_EMAIL", help="Skip the email prompt."),
    admin_name: str = typer.Option("", envvar="TGDRIVE_ADMIN_NAME", help="Skip the name prompt."),
    admin_password: str = typer.Option(
        "", envvar="TGDRIVE_ADMIN_PASSWORD", help="Skip the password prompt.", show_default=False
    ),
    bot_token: str = typer.Option("", envvar="TGDRIVE_BOT_TOKEN", help="Skip the token prompt."),
    chat_id: str = typer.Option("", envvar="TGDRIVE_CHAT_ID", help="Skip the chat prompt."),
) -> None:
    """Interactive first-run setup: admin account, Telegram storage, access."""
    db = open_db()
    total = 4
    out.print(
        Panel.fit(
            "[bold]Telegram Drive setup[/]\n"
            f"[dim]Data lives in {settings.sqlite_path.parent}[/]\n"
            "[dim]Press Ctrl+C to stop. Settings save at the end.[/]",
            border_style="cyan",
        )
    )
    try:
        step(1, total, "Admin account")
        # Accounts are saved right away so a later failure doesn't lose them.
        ask_account(db, admin_name, admin_email.strip().lower(), admin_password)

        step(2, total, "Telegram storage")
        out.print("[dim]Files go to a private Telegram channel. Skip this and they stay on this machine.[/]")
        updates: dict[str, Any] = {}
        token = ask_token(settings.tokens, bot_token)
        if token:
            chat = ask_chat(token, settings.storage_chat_id.strip(), chat_id)
            others = [t for t in settings.tokens if t != token]
            updates["bot_tokens"] = ",".join([token, *others])
            if chat:
                updates["storage_chat_id"] = chat
                if Confirm.ask("Send a test file to the channel? It gets deleted right after", default=True):
                    with out.status("Uploading…"):
                        probe = asyncio.run(send_probe(token, chat))
                    if probe["ok"]:
                        ok("Upload worked")
                    else:
                        err.print(f"[red]✗[/] {probe['error']}")

        step(3, total, "Limits and import")
        telegram = bool(updates.get("storage_chat_id") or settings.telegram_configured)
        current_mb = settings.max_upload_bytes // (1024 * 1024)
        cap = TELEGRAM_LIMIT_MB if telegram else 10_000
        while True:
            mb = IntPrompt.ask(
                f"Largest upload in MB{' [dim](Telegram allows 50)[/]' if telegram else ''}",
                default=min(current_mb, cap),
            )
            if 1 <= mb <= cap:
                break
            err.print(f"[red]Pick a number from 1 to {cap}.[/]")
        updates["max_upload_bytes"] = mb * 1024 * 1024
        if telegram:
            out.print("[dim]Import pulls in files posted straight into the channel.[/]")
            updates["import_schedule"] = ask_choice_value(
                "How often?", SCHEDULES, settings.import_schedule
            )

        step(4, total, "Access")
        updates["allow_signups"] = Confirm.ask(
            "Let anyone with the link create an account?", default=settings.allow_signups
        )
    except KeyboardInterrupt:
        out.print("\n[yellow]Stopped. Settings were not saved.[/]")
        db.close()
        raise typer.Exit(130) from None

    runtime.save(db, updates)
    db.close()
    out.print()
    summary = Table.grid(padding=(0, 2))
    summary.add_row("Storage", f"Telegram, chat {settings.storage_chat_id}" if settings.telegram_configured
                    else "This machine")
    summary.add_row("Upload limit", f"{settings.max_upload_bytes // (1024 * 1024)} MB")
    summary.add_row("Import", dict(SCHEDULES).get(settings.import_schedule, settings.import_schedule or "Off"))
    summary.add_row("Signups", "open" if settings.allow_signups else "admins only")
    out.print(Panel(summary, title="[green]Saved", border_style="green", expand=False))
    out.print("[dim]A running server picks this up on restart. You can change all of it later in Settings.[/]")


# ── status ─────────────────────────────────────────────────────────────────


@app.command()
def status(check: bool = typer.Option(True, help="Ask Telegram whether the bot can post.")) -> None:
    """Show how this drive is set up and whether Telegram works."""
    db = open_db()
    counts = {
        "accounts": db.execute("SELECT COUNT(*) FROM users").fetchone()[0],
        "files": db.execute("SELECT COUNT(*) FROM files").fetchone()[0],
        "local": db.execute("SELECT COUNT(*) FROM files WHERE storage_mode = 'local-relay'").fetchone()[0],
    }
    jobs = dict(db.execute("SELECT status, COUNT(*) FROM upload_jobs GROUP BY status").fetchall())
    admins = [row[0] for row in db.execute("SELECT email FROM users WHERE is_admin = 1")]
    db.close()

    table = Table.grid(padding=(0, 2))
    table.add_row("Database", str(settings.sqlite_path))
    table.add_row("Admins", ", ".join(admins) or "[yellow]none yet, run tgdrive setup[/]")
    table.add_row("Accounts", str(counts["accounts"]))
    table.add_row("Files", f"{counts['files']} ({counts['local']} on this machine)")
    table.add_row("Queue", f"{jobs.get('queued', 0)} waiting, {jobs.get('error', 0)} failed")
    tokens = settings.tokens
    table.add_row("Bots", ", ".join(mask(t) for t in tokens) or "[yellow]none[/]")
    table.add_row("Storage chat", settings.storage_chat_id or "[yellow]not set[/]")
    table.add_row("Upload limit", f"{settings.max_upload_bytes // (1024 * 1024)} MB")
    table.add_row("Import", settings.import_schedule or "off")
    table.add_row("Signups", "open" if settings.allow_signups else "admins only")
    table.add_row("Web app", settings.web_dir or "[dim]not served by this process[/]")
    out.print(Panel(table, title="Telegram Drive", expand=False))

    if check and settings.telegram_configured:
        for token in tokens:
            result = asyncio.run(check_chat(token, settings.storage_chat_id.strip()))
            if result["ok"]:
                ok(f"{mask(token)} can post in {result['title']}")
            else:
                err.print(f"[red]✗[/] {mask(token)}: {result['error']}")


# ── accounts ───────────────────────────────────────────────────────────────


@app.command("create-user")
def create_user(
    email: str = typer.Argument(...),
    full_name: str = typer.Option(..., "--name", prompt="Name"),
    password: str = typer.Option(..., prompt=True, hide_input=True, confirmation_prompt=True),
    admin: bool = typer.Option(False, "--admin", help="Let this account change settings."),
) -> None:
    """Create an account and its default folders."""
    if len(password) < 8:
        raise fail("Use at least 8 characters.")
    db = open_db()
    try:
        row = ensure_user(db, full_name.strip(), email.strip().lower(), password, admin or None)
    except ValueError as exc:
        raise fail(str(exc)) from exc
    finally:
        db.close()
    ok(f"Created {row['email']}{' (admin)' if row['is_admin'] else ''}")


@app.command()
def users() -> None:
    """List accounts."""
    db = open_db()
    rows = db.execute(
        """SELECT u.email, u.full_name, u.is_admin, u.created_at,
                  (SELECT COUNT(*) FROM files f WHERE f.owner_id = u.id) AS files
           FROM users u ORDER BY u.created_at"""
    ).fetchall()
    db.close()
    if not rows:
        out.print("No accounts yet. Run [cyan]tgdrive setup[/].")
        return
    table = Table("Email", "Name", "Role", "Files", "Created")
    for row in rows:
        table.add_row(row["email"], row["full_name"], "admin" if row["is_admin"] else "member",
                      str(row["files"]), row["created_at"][:10])
    out.print(table)


@app.command("reset-password")
def reset_password(
    email: str = typer.Argument(...),
    password: str = typer.Option(..., prompt="New password", hide_input=True, confirmation_prompt=True),
) -> None:
    """Set a new password for an account."""
    from app.core.security import hash_password

    if len(password) < 8:
        raise fail("Use at least 8 characters.")
    db = open_db()
    salt, digest = hash_password(password)
    cursor = db.execute(
        "UPDATE users SET password_salt = ?, password_hash = ? WHERE email = ?",
        (salt, digest, email.strip().lower()),
    )
    db.commit()
    db.close()
    if cursor.rowcount == 0:
        raise fail(f"No account for {email}")
    ok(f"Password changed for {email}")


@app.command()
def promote(
    email: str = typer.Argument(...),
    demote: bool = typer.Option(False, "--demote", help="Take admin away instead."),
) -> None:
    """Make an account admin, or take it away with --demote."""
    db = open_db()
    cursor = db.execute("UPDATE users SET is_admin = ? WHERE email = ?",
                        (0 if demote else 1, email.strip().lower()))
    if demote and db.execute("SELECT 1 FROM users WHERE is_admin = 1").fetchone() is None:
        db.rollback()
        db.close()
        raise fail("That would leave the drive without an admin.")
    db.commit()
    db.close()
    if cursor.rowcount == 0:
        raise fail(f"No account for {email}")
    ok(f"{email} is {'no longer' if demote else 'now'} an admin")


# ── files and jobs ─────────────────────────────────────────────────────────


@app.command("files")
def list_files(email: str = typer.Argument(...)) -> None:
    """Print one account's files."""
    db = open_db()
    owner = db.execute("SELECT id FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()
    if owner is None:
        db.close()
        raise fail(f"No account for {email}")
    rows = db.execute(
        """SELECT name, size_bytes, is_orphan, storage_mode FROM files
           WHERE owner_id = ? ORDER BY uploaded_at DESC""",
        (owner["id"],),
    ).fetchall()
    db.close()
    if not rows:
        out.print("no files")
        return
    table = Table("Size", "State", "Stored in", "Name")
    for row in rows:
        table.add_row(f"{row['size_bytes']:,}", "unsorted" if row["is_orphan"] else "filed",
                      row["storage_mode"], row["name"])
    out.print(table)


@app.command("import-channel")
def import_channel_command(email: str = typer.Option("", "--email")) -> None:
    """File new documents from the storage chat as unsorted, then exit."""
    db = open_db()
    try:
        result = asyncio.run(import_channel(db, email or None))
    finally:
        db.close()
    if result["status"] != "ok":
        raise fail(str(result["detail"]))
    ok(f"added {result['added']}, skipped {result['skipped']}")


@app.command()
def runs() -> None:
    """Print the last job runs."""
    db = open_db()
    rows = db.execute(
        "SELECT name, status, detail, started_at FROM job_runs ORDER BY started_at DESC LIMIT 20"
    ).fetchall()
    db.close()
    if not rows:
        out.print("no runs")
        return
    table = Table("Started", "Job", "Status", "Detail")
    for row in rows:
        table.add_row(row["started_at"][:19], row["name"], row["status"], row["detail"])
    out.print(table)


@app.command()
def serve() -> None:
    """Run the web server in the foreground."""
    from app.main import main

    main()
