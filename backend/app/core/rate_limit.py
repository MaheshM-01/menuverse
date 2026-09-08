"""
SlowAPI Rate Limiter — Proxy-Aware Real Client IP Extractor.

Extracts real client IP from Cloudflare (CF-Connecting-IP) or Nginx (X-Forwarded-For)
headers to prevent rate limiting all requests to container IP.
"""

import logging
from fastapi import Request
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.config import settings

logger = logging.getLogger(__name__)


def get_real_client_ip(request: Request) -> str:
    """
    Extract real client IP address from proxy headers.

    Precedence:
      1. CF-Connecting-IP (Cloudflare)
      2. X-Forwarded-For (Nginx / Load Balancer)
      3. Fallback to direct client host
    """
    cf_ip = request.headers.get("CF-Connecting-IP")
    if cf_ip:
        return cf_ip.strip()

    xff = request.headers.get("X-Forwarded-For")
    if xff:
        # X-Forwarded-For may contain comma-separated list: "client, proxy1, proxy2"
        client_ip = xff.split(",")[0].strip()
        if client_ip:
            return client_ip

    return get_remote_address(request)


# Limiter instance backed by Redis
limiter = Limiter(
    key_func=get_real_client_ip,
    storage_uri=settings.REDIS_URL,
    default_limits=["60/minute"],
)

# Endpoint rate limit constants
LIMIT_PAYMENTS_INITIATE = "10/minute"
LIMIT_PAYMENTS_VERIFY = "20/minute"
LIMIT_PAYMENTS_REFUND = "5/minute"
LIMIT_WEBHOOKS = "200/minute"
LIMIT_GST_EXPORT = "3/minute"
