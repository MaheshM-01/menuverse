"""
General Ledger Service — Double-Entry Bookkeeping for Billing System.
"""

import logging
import uuid
from decimal import Decimal
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import LedgerEntry

logger = logging.getLogger(__name__)


async def record_ledger_entry(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    debit_account: str,
    credit_account: str,
    amount: Decimal,
    payment_id: Optional[uuid.UUID] = None,
    narration: Optional[str] = None,
) -> LedgerEntry:
    """Record a double-entry ledger transaction."""
    entry = LedgerEntry(
        tenant_id=tenant_id,
        payment_id=payment_id,
        debit_account=debit_account,
        credit_account=credit_account,
        amount=amount,
        narration=narration or f"Payment {payment_id} recorded",
    )
    db.add(entry)
    logger.info(f"Ledger entry recorded: DR {debit_account} / CR {credit_account} amount=₹{amount}")
    return entry
