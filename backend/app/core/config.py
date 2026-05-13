from pydantic_settings import BaseSettings
from cryptography.fernet import Fernet


class Settings(BaseSettings):
    APP_NAME: str = "AutomateFLC"
    DATABASE_URL: str = "sqlite+aiosqlite:///./automate_flc.db"
    SECRET_KEY: str = "change-this-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    ANTHROPIC_API_KEY: str = ""
    ENCRYPTION_KEY: str = Fernet.generate_key().decode()

    model_config = {"env_file": ".env", "extra": "allow"}


settings = Settings()
cipher = Fernet(settings.ENCRYPTION_KEY.encode())


def encrypt_value(value: str) -> str:
    return cipher.encrypt(value.encode()).decode()


def decrypt_value(value: str) -> str:
    return cipher.decrypt(value.encode()).decode()
