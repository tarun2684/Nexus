from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite+aiosqlite:///./test.db"
    redis_url: str = "redis://localhost:6379"
    cors_origins: str = "http://localhost:3000"

    # --- Sprint 6: leaderboard + anti-cheat ---
    rate_limit_per_minute: int = 60  # write requests per user per minute

    # --- Sprint 7: photo storage (Cloudflare R2, S3-compatible) ---
    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket: str = "nexus-photos"
    r2_endpoint_url: str = ""  # e.g. https://<account_id>.r2.cloudflarestorage.com
    max_upload_bytes: int = 5 * 1024 * 1024  # 5 MB hard cap
    presign_upload_ttl: int = 300  # seconds the upload URL stays valid
    presign_read_ttl: int = 3600  # seconds the feed image URL stays valid


settings = Settings()
