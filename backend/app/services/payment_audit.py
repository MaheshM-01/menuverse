"""
Payment Audit Log Service — Immutable Financial Event Recorder.
"""

import logging
import uuid
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import PaymentAuditLog

logger = logging.getLogger(__name__)


async def record_payment_audit_log(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    payment_id: uuid.UUID,
    old_status: str,
    new_status: str,
    changed_by: Optional[uuid.UUID] = None,
    reason: Optional[str] = None,
    ip_address: Optional[str] = None,
) -> PaymentAuditLog:
    """Record an immutable audit log entry for payment status transition."""
    audit_entry = PaymentAuditLog(
        tenant_id=tenant_id,
        payment_id=payment_id,
        old_status=old_status,
        new_status=new_status,
        changed_by=changed_by,
        reason=reason,
        ip_address=ip_address,
    )
    db.add(audit_entry)
    logger.info(f"Payment audit log recorded: Payment {payment_id} ({old_status} -> {new_status})")
    return audit_entry
