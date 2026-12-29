import os
import unittest
from unittest.mock import patch
os.environ.setdefault('JWT_SECRET', 'isolated-test-only')
from fastapi import HTTPException
from starlette.requests import Request
from redis.exceptions import ConnectionError
from app.config import settings
from app.rate_limits import auth_rate_limit


class RateLimitTests(unittest.TestCase):
    def test_limit_boundary_and_dependency_failure(self):
        request = Request({'type': 'http', 'client': ('192.0.2.1', 1234)})
        with patch.object(settings, 'auth_requests_per_minute', 20):
            with patch('app.rate_limits.redis_client.eval', return_value=20):
                auth_rate_limit(request)
            with patch('app.rate_limits.redis_client.eval', return_value=21), self.assertRaises(HTTPException) as limited:
                auth_rate_limit(request)
            self.assertEqual(limited.exception.status_code, 429)
            with patch('app.rate_limits.redis_client.eval', side_effect=ConnectionError()), self.assertRaises(HTTPException) as unavailable:
                auth_rate_limit(request)
            self.assertEqual(unavailable.exception.status_code, 503)
