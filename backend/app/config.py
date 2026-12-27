"""Settings, read from the environment or a local .env file."""
import secrets

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_ignore_empty=True, extra="ignore")

    DATABASE_URL: str = "sqlite:///./education.db"
    # Without SECRET_KEY every start gets its own random key, so tokens can never be forged
    # from a default in this repository. Set it to keep people signed in across restarts.
    SECRET_KEY: str = Field(default_factory=lambda: secrets.token_hex(32), min_length=32)
    CORS_ORIGINS: str = "http://localhost:5173,https://rag-education-system.vercel.app"
    GOOGLE_CLIENT_ID: str = ""

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.8-flash"
    # Changing this makes stored vectors incomparable with new ones: re-upload files after.
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"

    # Every question and upload costs API quota, so each account has a ceiling.
    DAILY_QUESTION_LIMIT: int = 50
    MAX_COURSES: int = 20
    MAX_FILES_PER_COURSE: int = 30


settings = Settings()
