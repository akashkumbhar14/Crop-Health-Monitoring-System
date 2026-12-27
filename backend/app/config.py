from pydantic_settings import BaseSettings
from typing import List, Literal
from pathlib import Path
from functools import lru_cache


def resolve_env_file(directory: Path) -> Path:
    """Prefer this checkout's .env, otherwise allow a private local file reference."""
    local = directory / ".env"
    reference = directory / ".env.path"
    if not reference.is_file() or (local.is_file() and local.stat().st_size):
        return local
    target = Path(reference.read_text(encoding="utf-8-sig").strip())
    if not target.is_absolute() or target.name != ".env" or not target.is_file():
        raise RuntimeError("Check backend/.env.path. It must point to an existing .env file.")
    return target


class Settings(BaseSettings):

    # ── App ───────────────────────────────────────────────────────────────
    APP_NAME: str = "AgroAssist"
    APP_ENV: Literal["local", "development", "production"] = "local"
    APP_PORT: int = 8000
    DEBUG: bool = True

    # ── Security ──────────────────────────────────────────────────────────
    SECRET_KEY: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # ── MongoDB ───────────────────────────────────────────────────────────
    MONGODB_URL: str = "mongodb://localhost:27017"
    MONGODB_DB_NAME: str = "agroassist"

    # ── Twilio (OTP) ──────────────────────────────────────────────────────
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_VERIFY_SERVICE_SID: str = ""
    OTP_PROVIDER: Literal["console", "twilio_verify", "twilio_sms", "disabled"] = "twilio_verify"
    TWILIO_PHONE_NUMBER: str = ""
    EMAIL_OTP_TRANSPORT: Literal["disabled", "smtp", "gmail_api"] = "disabled"
    GMAIL_USER: str = ""
    GMAIL_CLIENT_ID: str = ""
    GMAIL_CLIENT_SECRET: str = ""
    GMAIL_REFRESH_TOKEN: str = ""
    MAIL_FROM: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASS: str = ""

    COPERNICUS_CLIENT_ID: str = ""
    COPERNICUS_CLIENT_SECRET: str = ""

    EXPERT_FARMER_IDS: str = ""

    # Chat provider
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-20b"
    GROQ_TEMPERATURE: float = 0.2

    # ── Weather ───────────────────────────────────────────────────────────
    WEATHER_API_KEY: str = ""
    WEATHER_API_URL: str = "https://api.openweathermap.org/data/2.5"

    # ── Cloudinary (image uploads) ────────────────────────────────────────
    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""
    CLOUDINARY_FOLDER: str = "agroassist/crop_images"

    # ── ML Model ──────────────────────────────────────────────────────────
    ML_MODEL_PATH: str = "app/ai/ml/models/DenseNetSVM_Model.h5"
    ML_IMAGE_SIZE: int = 224                   # DenseNet input size
    ML_CONFIDENCE_THRESHOLD: float = 0.60      # below this = uncertain

    # ── RAG (Chroma vector store) ─────────────────────────────────────────
    OPENAI_API_KEY: str = ""
    CHROMA_DB_PATH: str = "app/ai/rag/chroma_db"
    RAG_COLLECTION_NAME: str = "sugarcane_knowledge"
    RAG_TOP_K: int = 4
    RAG_CHUNK_SIZE: int = 500
    RAG_CHUNK_OVERLAP: int = 50

    # ── Conversation Memory (stored in MongoDB) ───────────────────────────
    MEMORY_MAX_TURNS: int = 5                  # last 5 Q&A pairs
    MEMORY_TTL_SECONDS: int = 86400            # auto-delete after 24hrs

    # ── CORS ──────────────────────────────────────────────────────────────
    ALLOWED_ORIGINS: str = "http://localhost:3000,http://localhost:8081,http://localhost:8083"

    @property
    def is_local(self) -> bool:
        return self.APP_ENV == "local"

    @property
    def otp_provider(self) -> Literal["console", "twilio_verify", "twilio_sms", "disabled"]:
        if self.OTP_PROVIDER == "disabled":
            return "disabled"
        if self.is_local:
            return "console"
        # Existing .env files may still contain the old console setting.
        return "twilio_sms" if self.OTP_PROVIDER == "twilio_sms" else "twilio_verify"

    @property
    def debug_enabled(self) -> bool:
        return self.is_local and self.DEBUG

    def get_allowed_origins(self) -> List[str]:
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",")]

    class Config:
        env_file = resolve_env_file(Path(__file__).resolve().parents[1])
        env_file_encoding = "utf-8-sig"
        hide_input_in_errors = True
        case_sensitive = True
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    """
    Cached settings — reads .env once at startup.
    Usage:
        from app.config import get_settings
        settings = get_settings()
    """
    return Settings()


settings = get_settings()
