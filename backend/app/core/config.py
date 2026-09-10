"""
Core configuration — loads all environment variables via Pydantic BaseSettings.
"""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(BACKEND_DIR / ".env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # PostgreSQL
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/restaurant_ai_db"

    # DB Pool Tuning
    DATABASE_POOL_SIZE: int = 20
    DATABASE_MAX_OVERFLOW: int = 10
    DATABASE_POOL_TIMEOUT: int = 30
    DATABASE_POOL_RECYCLE: int = 1800  # Recycle connections every 30 mins

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # JWT Auth
    JWT_SECRET_KEY: str = "super-secret-key-change-this-in-production"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRY_MINUTES: int = 10080  # 7 days for stable admin sessions

    # Payment Gateway (gateway-agnostic — swap provider via env)
    PAYMENT_GATEWAY: str = "manual"          # "stripe" | "manual" | "mock"
    PAYMENT_WEBHOOK_SECRET: str = ""         # Gateway webhook secret for signature verification
    PAYMENT_EXPIRY_MINUTES: int = 15         # Auto-expire unpaid payments after N minutes

    # Razorpay (V11 Plan)
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    RAZORPAY_WEBHOOK_SECRET: str = ""

    # Stripe (GitHub Student Pack — alternative gateway)
    STRIPE_SECRET_KEY: str = ""
    STRIPE_PUBLISHABLE_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""

    # SendGrid (free 100/day tier)
    SENDGRID_API_KEY: str = ""
    SENDGRID_FROM_EMAIL: str = "billing@menukit.ai"

    # 3D Model Generation (NVIDIA NIM TRELLIS + HuggingFace fallback)
    NVIDIA_API_KEY: str = ""
    MODEL3D_PROVIDER: str = "nvidia"  # "nvidia" | "huggingface" | "disabled"
    HUGGINGFACE_SPACE: str = "stabilityai/TripoSR"

    # Server & Environment
    ENVIRONMENT: str = "development"
    OTP_MOCK_MODE: bool = True
    APP_HOST: str = "0.0.0.0"
    APP_PORT: int = 8000
    APP_DEBUG: bool = True
    APP_VERSION: str = "4.0.0"
    SESSION_ISOLATION_ENABLED: bool = True
    SESSION_TTL_MINUTES: int = 45

    # Frontend
    FRONTEND_URL: str = "http://localhost:3000"
    CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://localhost:3001",
    ]

    # Backup
    BACKUP_PASSPHRASE: str = ""

    @property
    def SYNC_DATABASE_URL(self) -> str:
        """Synchronous DB URL for Alembic migrations."""
        return self.DATABASE_URL.replace(
            "postgresql+asyncpg", "postgresql+psycopg2"
        )


settings = Settings()

