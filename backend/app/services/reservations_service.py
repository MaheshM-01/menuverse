"""
Table Reservations Service — Pre-Booking Mode & Advance Menu Pre-Ordering.
"""

import uuid
from datetime import datetime, date, time

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import TableReservation, Table


class ReservationsService:
    """Service to create, manage, and confirm pre-booking table reservations."""

    @staticmethod
    async def create_reservation(
        db: AsyncSession,
        tenant_id: uuid.UUID,
        customer_name: str,
        customer_phone: str,
        reservation_datetime: datetime,
        party_size: int = 2,
        table_id: int | None = None,
        pre_order_json: dict | None = None,
        notes: str | None = None,
    ) -> dict:
        """Customer: Create advance pre-booking reservation."""
        reservation = TableReservation(
            tenant_id=tenant_id,
            customer_name=customer_name,
            customer_phone=customer_phone,
            table_id=table_id,
            reservation_date=reservation_datetime,
            party_size=party_size,
            status="CONFIRMED",
            pre_order_json=pre_order_json,
            notes=notes,
        )
        db.add(reservation)
        await db.flush()

        res_code = f"#RES-{uuid.uuid4().hex[:6].upper()}"

        return {
            "reservation_id": str(reservation.id),
            "reservation_code": res_code,
            "customer_name": reservation.customer_name,
            "customer_phone": reservation.customer_phone,
            "party_size": reservation.party_size,
            "reservation_date": reservation.reservation_date.isoformat(),
            "status": reservation.status,
            "has_pre_order": bool(pre_order_json),
        }

    @staticmethod
    async def list_reservations(
        db: AsyncSession,
        tenant_id: uuid.UUID,
    ) -> list[dict]:
        """Admin: List all tenant reservations."""
        result = await db.execute(
            select(TableReservation)
            .where(TableReservation.tenant_id == tenant_id)
            .order_by(TableReservation.reservation_date.asc())
        )
        reservations = result.scalars().all()

        return [
            {
                "reservation_id": str(r.id),
                "customer_name": r.customer_name,
                "customer_phone": r.customer_phone,
                "party_size": r.party_size,
                "reservation_date": r.reservation_date.isoformat(),
                "status": r.status,
                "pre_order": r.pre_order_json,
                "notes": r.notes,
            }
            for r in reservations
        ]
