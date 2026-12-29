from pydantic_settings import BaseSettings
from pydantic import Field


class Settings(BaseSettings):
    database_url: str = "postgresql://easyconvert:easyconvert_dev@postgres:5432/easyconvert"
    redis_url: str = "redis://redis:6379/0"
    celery_broker_url: str = "redis://redis:6379/0"
    celery_result_backend: str = "redis://redis:6379/1"
    debug: bool = False
    result_dir: str = "/tmp/results"
    file_retention_hours: int = Field(default=24, ge=1)
    max_pending_tasks: int = Field(default=0, ge=0)
    daily_ocr_task_limit: int = Field(default=0, ge=0)
    max_user_storage_mb: int = Field(default=0, ge=0)
    allow_guest_uploads: bool = True
    auth_requests_per_minute: int = Field(default=0, ge=0)

    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440  # 24 hours

    wechat_appid: str = ""
    wechat_secret: str = ""

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
