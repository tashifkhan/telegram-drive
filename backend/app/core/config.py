from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    secret_key: str = ""
    access_token_expire_minutes: int = 1440
    database_url: str = "sqlite:///./data/tgdrive.db"
    bot_tokens: str = ""
    storage_chat_id: str = ""
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    max_upload_bytes: int = 25 * 1024 * 1024
    import_owner_email: str = ""
    import_schedule: str = ""
    allow_signups: bool = True
    # Built web app (web/dist/client). When set, this process serves the UI too.
    web_dir: str = ""

    @property
    def tokens(self) -> list[str]:
        return [part.strip() for part in self.bot_tokens.split(",") if part.strip()]

    @property
    def telegram_configured(self) -> bool:
        return bool(self.tokens and self.storage_chat_id.strip())

    @property
    def origins(self) -> list[str]:
        return [part.strip() for part in self.cors_origins.split(",") if part.strip()]

    @property
    def sqlite_path(self) -> Path:
        raw = self.database_url.removeprefix("sqlite:///")
        return Path(raw).resolve()

    @sqlite_path.setter
    def sqlite_path(self, value: Path) -> None:
        self.database_url = f"sqlite:///{value}"


settings = Settings()
