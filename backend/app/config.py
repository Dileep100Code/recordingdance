import json
import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


IS_VERCEL = os.environ.get("VERCEL") == "1"
BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent
APP_CONFIG_PATH = REPO_ROOT / "app.config.json"
UPLOAD_DIR = Path("/tmp/uploads") if IS_VERCEL else (BASE_DIR / "uploads")
EVENT_UPLOAD_DIR = UPLOAD_DIR / "events"
TRAFFIC_UPLOAD_DIR = UPLOAD_DIR / "traffic"


def load_shared_server_url() -> str:
    try:
        if APP_CONFIG_PATH.exists():
            data = json.loads(APP_CONFIG_PATH.read_text(encoding="utf-8"))
            url = str(data.get("server_url") or "").strip().rstrip("/")
            if url:
                return url
    except Exception:
        pass
    return "https://recordingdance.online"


SHARED_SERVER_URL = load_shared_server_url()


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_ENV: str = "production" if IS_VERCEL else "development"
    FESTIVAL_YEAR: int = 2027
    DATABASE_URL: str = ""

    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""

    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_SUBJECT: str = "mailto:notifications@diginovas.in"

    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,"
        "https://recordingdance.online,https://www.recordingdance.online"
    )

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]
        if SHARED_SERVER_URL and SHARED_SERVER_URL not in origins:
            origins.append(SHARED_SERVER_URL)
        return origins

    @property
    def effective_database_url(self) -> str:
        if self.DATABASE_URL and self.DATABASE_URL.strip():
            return self.DATABASE_URL.strip()
        if IS_VERCEL:
            return "sqlite:////tmp/sankranti_2027.db"
        sqlite_path = BASE_DIR / "sankranti_2027.db"
        return f"sqlite:///{sqlite_path.as_posix()}"

    @property
    def cloudinary_enabled(self) -> bool:
        return bool(
            self.CLOUDINARY_CLOUD_NAME
            and self.CLOUDINARY_API_KEY
            and self.CLOUDINARY_API_SECRET
        )


settings = Settings()
EVENT_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
TRAFFIC_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
