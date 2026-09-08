"""
QR Security — Cryptographic HMAC Signature for Table Access.

Ensures table QR URLs (/r/:slug/t/:qr_token?sig=...) cannot be tampered with or brute-forced.
"""

import hashlib
import hmac
import uuid
from app.core.config import settings


def generate_qr_signature(table_id: int, qr_version: int, qr_token: uuid.UUID | str) -> str:
    """Generate 16-char HMAC-SHA256 signature for a table QR token."""
    key = settings.JWT_SECRET_KEY.encode("utf-8")
    msg = f"{table_id}:{qr_version}:{str(qr_token)}".encode("utf-8")
    return hmac.new(key, msg, hashlib.sha256).hexdigest()[:16]


def verify_qr_signature(table_id: int, qr_version: int, qr_token: uuid.UUID | str, sig: str) -> bool:
    """Verify HMAC signature using constant-time comparison."""
    if not sig:
        return False
    expected_sig = generate_qr_signature(table_id, qr_version, qr_token)
    return hmac.compare_digest(expected_sig, sig)
