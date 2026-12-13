from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.core.config import settings

scheduler: AsyncIOScheduler | None = None


async def _run_import() -> None:
    from app.main import db
    from app.services.jobs import import_channel

    await import_channel(db)


def start() -> None:
    """One daily import, only when IMPORT_SCHEDULE is set.

    Call this from the FastAPI lifespan of a single worker. A second worker
    starts a second scheduler and the job runs twice.
    """
    global scheduler
    schedule = settings.import_schedule.strip()
    if not schedule or (scheduler is not None and scheduler.running):
        return
    parts = schedule.split()
    if len(parts) != 5:
        raise RuntimeError("IMPORT_SCHEDULE needs five cron fields: minute hour day month day_of_week")
    minute, hour, day, month, day_of_week = parts
    scheduler = AsyncIOScheduler()
    scheduler.add_job(
        _run_import,
        CronTrigger(minute=minute, hour=hour, day=day, month=month, day_of_week=day_of_week),
        id="import-channel",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
    )
    scheduler.start()


def stop() -> None:
    global scheduler
    if scheduler is not None and scheduler.running:
        scheduler.shutdown(wait=False)
    scheduler = None


def validate(schedule: str) -> None:
    """Raise ValueError when a cron string would not start."""
    parts = schedule.split()
    if len(parts) != 5:
        raise ValueError("Use five cron fields: minute hour day month day_of_week")
    minute, hour, day, month, day_of_week = parts
    CronTrigger(minute=minute, hour=hour, day=day, month=month, day_of_week=day_of_week)


def reload() -> None:
    """Apply a schedule change from the settings page."""
    stop()
    start()


def next_run() -> str | None:
    if scheduler is None or not scheduler.running:
        return None
    job = scheduler.get_job("import-channel")
    when = getattr(job, "next_run_time", None) if job else None
    return when.isoformat() if when else None
