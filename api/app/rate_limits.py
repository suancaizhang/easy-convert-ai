import hashlib
from fastapi import HTTPException, Request
from redis.exceptions import RedisError
from app.config import settings
from app.redis_client import redis_client

AUTH_WINDOW = """
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], 60) end
return count
"""


def auth_rate_limit(request: Request):
    limit = settings.auth_requests_per_minute
    if not limit:
        return
    # request.client is set only by the configured trusted proxy, never by
    # application-level parsing of arbitrary forwarding headers.
    host = request.client.host if request.client else 'unknown'
    key = 'auth-rate:' + hashlib.sha256(host.encode()).hexdigest()
    try:
        count = redis_client.eval(AUTH_WINDOW, 1, key)
    except RedisError:
        raise HTTPException(503, '登录服务暂时不可用，请稍后重试') from None
    if count > limit:
        raise HTTPException(429, '登录请求过于频繁，请稍后重试', headers={'Retry-After': '60'})
