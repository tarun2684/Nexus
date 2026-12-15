from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite+aiosqlite:///./test.db"
    redis_url: str = "redis://localhost:6379"
    secret_key: str = "change-me-in-prod"
    access_token_expire_minutes: int = 60 * 24 * 7  # 7 days
    invite_ttl_days: int = 14


settings = Settings()
