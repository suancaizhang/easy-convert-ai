"""Fail production startup before migrations if credentials are placeholders."""
import os
import sys
from sqlalchemy.engine import make_url
from app.config import settings


def validate_database_profile():
    url = make_url(settings.database_url)
    if (url.get_backend_name() != 'postgresql' or url.host != 'postgres' or url.port not in (None, 5432)
            or url.database != os.getenv('POSTGRES_DB', 'easyconvert')
            or url.username != os.getenv('POSTGRES_USER', 'easyconvert')
            or url.password != os.getenv('POSTGRES_PASSWORD')):
        raise SystemExit('Single-host operations require DATABASE_URL to match this Compose postgres service')


def validate_release():
    validate_database_profile()
    errors = []
    if len(settings.jwt_secret) < 32 or settings.jwt_secret == 'change-this-in-production':
        errors.append('JWT_SECRET must be an independent random secret of at least 32 characters')
    password = make_url(settings.database_url).password or ''
    if len(password) < 16 or password == 'easyconvert_dev':
        errors.append('DATABASE_URL must contain a production database password of at least 16 characters')
    if not settings.wechat_appid or not settings.wechat_secret:
        errors.append('WECHAT_APPID and WECHAT_SECRET are required')
    if not (os.getenv('PADDLEOCR_ACCESS_TOKEN') or os.getenv('PADDLE_OCR_TOKEN')):
        errors.append('PADDLEOCR_ACCESS_TOKEN or PADDLE_OCR_TOKEN is required for the full release')
    if settings.file_retention_hours < 1:
        errors.append('FILE_RETENTION_HOURS must be positive')
    if errors:
        raise SystemExit('\n'.join(errors))
    print('Production configuration checks passed; no credentials displayed.')


if __name__ == '__main__':
    if '--database-only' in sys.argv:
        validate_database_profile()
    else:
        validate_release()
