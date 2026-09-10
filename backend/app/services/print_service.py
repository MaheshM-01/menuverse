"""
Print Gateway Service — ESC/POS Binary Generation, Multi-Brand Dialects,
Template Rendering, and Print Job Queue Management.

Supported Dialects:
- Epson (Standard ESC/POS)
- Bixolon (SRP series)
- Star Micronics (Star Mode / Line Mode)
- TVS Electronics (RP series)
- Generic ESC/POS (compatible with all Chinese/OEM thermal printers)
"""

import base64
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import select, and_, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import PrintJob, Tenant, TenantPrinter


# ---------------------------------------------------------------------------
# 1. ESC/POS Brand Dialect Command Sets
# ---------------------------------------------------------------------------
class ESCPOSDialect:
    """Provides brand-specific ESC/POS command sequences."""

    @staticmethod
    def init(brand: str = "epson") -> bytes:
        return b"\x1b@"

    @staticmethod
    def align(alignment: str = "left", brand: str = "epson") -> bytes:
        val = {
            "left": b"\x1ba\x00",
            "center": b"\x1ba\x01",
            "right": b"\x1ba\x02",
        }.get(alignment.lower(), b"\x1ba\x00")
        return val

    @staticmethod
    def bold(enable: bool = True, brand: str = "epson") -> bytes:
        return b"\x1bE\x01" if enable else b"\x1bE\x00"

    @staticmethod
    def double_size(enable: bool = True, brand: str = "epson") -> bytes:
        # Width + Height expansion
        return b"\x1d!\x11" if enable else b"\x1d!\x00"

    @staticmethod
    def double_height(enable: bool = True, brand: str = "epson") -> bytes:
        return b"\x1d!\x01" if enable else b"\x1d!\x00"

    @staticmethod
    def underline(enable: bool = True, brand: str = "epson") -> bytes:
        return b"\x1b-\x01" if enable else b"\x1b-\x00"

    @staticmethod
    def cut(brand: str = "epson") -> bytes:
        brand = brand.lower()
        if "star" in brand:
            return b"\n\n\n\x1bd0"  # Star partial cut
        # Epson / Bixolon / TVS / Generic partial cut with 3 line feeds
        return b"\n\n\n\x1dVA\x00"

    @staticmethod
    def cash_drawer(brand: str = "epson") -> bytes:
        brand = brand.lower()
        if "star" in brand:
            return b"\x07"  # Star bell/drawer kick
        # Epson / Bixolon / TVS standard kick (pin 2, 50ms)
        return b"\x1bp\x00\x19\xfa"


# ---------------------------------------------------------------------------
# 2. Template Rendering Engine (ESC/POS Binary Generation)
# ---------------------------------------------------------------------------
class PrinterTemplateEngine:
    """Renders structured JSON into raw ESC/POS binary bytes."""

    def __init__(self, paper_width_chars: int = 42):
        self.width = paper_width_chars  # 42 chars for 80mm, 32 for 58mm

    def _line(self, char: str = "-") -> bytes:
        return (char * self.width).encode("ascii") + b"\n"

    def _two_col(self, left: str, right: str, width: int | None = None) -> str:
        w = width or self.width
        space_len = max(1, w - len(left) - len(right))
        return f"{left}{' ' * space_len}{right}"

    def render_kot(self, data: dict, brand: str = "epson") -> bytes:
        """Render Kitchen Order Ticket (KOT)."""
        d = ESCPOSDialect
        buf = bytearray()

        buf.extend(d.init(brand))
        buf.extend(d.align("center", brand))
        buf.extend(d.bold(True, brand))
        buf.extend(d.double_size(True, brand))
        buf.extend(b"*** K.O.T ***\n")
        buf.extend(d.double_size(False, brand))
        buf.extend(d.bold(False, brand))

        restaurant_name = data.get("restaurant_name", "RESTAURANT")
        buf.extend(f"{restaurant_name}\n".encode("utf-8"))
        buf.extend(self._line("="))

        # Metadata
        buf.extend(d.align("left", brand))
        buf.extend(d.bold(True, brand))
        order_no = data.get("order_number", "#---")
        table_no = data.get("table_number", "Takeaway")
        destination = data.get("destination", "")
        qr_mode = data.get("qr_mode", "DINE")

        if destination or qr_mode in ["ROOM", "ZONE"]:
            dest_header = destination if destination else f"{qr_mode} SERVICE"
            buf.extend(d.align("center", brand))
            buf.extend(d.double_size(True, brand))
            buf.extend(f"*** {dest_header.upper()} ***\n".encode("utf-8"))
            buf.extend(d.double_size(False, brand))
            buf.extend(d.align("left", brand))
            buf.extend(f"KOT #{order_no}   SERVICE: {qr_mode}   DEST: {dest_header}\n".encode("utf-8"))
        else:
            buf.extend(f"KOT #{order_no}   TABLE: {table_no}\n".encode("utf-8"))
        buf.extend(d.bold(False, brand))

        server = data.get("server_name", "Captain")
        time_str = data.get("timestamp", datetime.now().strftime("%d-%b %H:%M:%S"))
        buf.extend(self._two_col(f"Server: {server}", time_str).encode("utf-8") + b"\n")
        buf.extend(self._line("-"))

        # Items Table
        buf.extend(d.bold(True, brand))
        buf.extend(f"{'QTY':<5} {'ITEM NAME':<28} {'TYPE':>7}\n".encode("utf-8"))
        buf.extend(d.bold(False, brand))
        buf.extend(self._line("-"))

        items = data.get("items", [])
        for item in items:
            qty = str(item.get("quantity", 1))
            name = item.get("name", "Item")[:27]
            item_type = item.get("type", "NEW")  # NEW / REPEAT / MODIFIED

            buf.extend(d.bold(True, brand))
            buf.extend(f"{qty:<5} {name:<28} {item_type:>7}\n".encode("utf-8"))
            buf.extend(d.bold(False, brand))

            notes = item.get("notes") or item.get("modifiers")
            if notes:
                buf.extend(f"   >> INSTRUCTION: {notes}\n".encode("utf-8"))

        buf.extend(self._line("-"))
        special_instructions = data.get("special_instructions")
        if special_instructions:
            buf.extend(d.bold(True, brand))
            buf.extend(f"ORDER NOTE: {special_instructions}\n".encode("utf-8"))
            buf.extend(d.bold(False, brand))
            buf.extend(self._line("-"))

        buf.extend(d.align("center", brand))
        buf.extend(b"Kitchen Copy - Dispatch Immediately\n")
        buf.extend(d.cut(brand))

        return bytes(buf)

    def render_receipt(self, data: dict, brand: str = "epson", open_drawer: bool = False) -> bytes:
        """Render Customer Tax Invoice / Final Receipt."""
        d = ESCPOSDialect
        buf = bytearray()

        buf.extend(d.init(brand))
        if open_drawer:
            buf.extend(d.cash_drawer(brand))

        # Header
        buf.extend(d.align("center", brand))
        buf.extend(d.bold(True, brand))
        buf.extend(d.double_size(True, brand))
        restaurant_name = data.get("restaurant_name", "MenuKit Restaurant")
        buf.extend(f"{restaurant_name}\n".encode("utf-8"))
        buf.extend(d.double_size(False, brand))

        address = data.get("address", "")
        if address:
            buf.extend(d.bold(False, brand))
            buf.extend(f"{address}\n".encode("utf-8"))

        phone = data.get("phone", "")
        if phone:
            buf.extend(f"Ph: {phone}\n".encode("utf-8"))

        gstin = data.get("gstin", "")
        if gstin:
            buf.extend(f"GSTIN: {gstin}\n".encode("utf-8"))

        buf.extend(d.bold(True, brand))
        buf.extend(b"TAX INVOICE\n")
        buf.extend(d.bold(False, brand))
        buf.extend(self._line("="))

        # Metadata
        buf.extend(d.align("left", brand))
        inv_no = data.get("invoice_number", "INV-001")
        date_str = data.get("timestamp", datetime.now().strftime("%d-%b-%Y %H:%M"))
        buf.extend(self._two_col(f"Bill No: {inv_no}", date_str).encode("utf-8") + b"\n")

        table = data.get("table_number", "Direct Takeaway")
        buf.extend(self._two_col(f"Table: {table}", f"Pay: {data.get('payment_mode', 'CASH')}").encode("utf-8") + b"\n")
        buf.extend(self._line("-"))

        # Items
        buf.extend(d.bold(True, brand))
        buf.extend(f"{'ITEM':<22} {'QTY':>4} {'RATE':>7} {'AMOUNT':>8}\n".encode("utf-8"))
        buf.extend(d.bold(False, brand))
        buf.extend(self._line("-"))

        items = data.get("items", [])
        for item in items:
            name = item.get("name", "Item")[:22]
            qty = str(item.get("quantity", 1))
            rate = f"{float(item.get('rate', 0)):.2f}"
            amt = f"{float(item.get('amount', 0)):.2f}"
            buf.extend(f"{name:<22} {qty:>4} {rate:>7} {amt:>8}\n".encode("utf-8"))

        buf.extend(self._line("-"))

        # Totals
        subtotal = f"Rs.{float(data.get('subtotal', 0)):.2f}"
        cgst = f"Rs.{float(data.get('cgst', 0)):.2f}"
        sgst = f"Rs.{float(data.get('sgst', 0)):.2f}"
        discount = f"Rs.{float(data.get('discount', 0)):.2f}"
        grand_total = f"Rs.{float(data.get('grand_total', 0)):.2f}"

        buf.extend(self._two_col("Subtotal:", subtotal).encode("utf-8") + b"\n")
        if float(data.get("discount", 0)) > 0:
            buf.extend(self._two_col("Discount:", f"-{discount}").encode("utf-8") + b"\n")
        buf.extend(self._two_col("CGST (2.5%):", cgst).encode("utf-8") + b"\n")
        buf.extend(self._two_col("SGST (2.5%):", sgst).encode("utf-8") + b"\n")
        buf.extend(self._line("-"))

        # Grand Total Highlight
        buf.extend(d.bold(True, brand))
        buf.extend(d.double_height(True, brand))
        buf.extend(self._two_col("GRAND TOTAL:", grand_total).encode("utf-8") + b"\n")
        buf.extend(d.double_height(False, brand))
        buf.extend(d.bold(False, brand))
        buf.extend(self._line("="))

        # Footer
        buf.extend(d.align("center", brand))
        buf.extend(b"Thank you for dining with us!\n")
        buf.extend(b"Please visit again\n")
        buf.extend(d.cut(brand))

        return bytes(buf)


# ---------------------------------------------------------------------------
# 3. Print Job Manager (Idempotent DB Queue & Agent Dispatcher)
# ---------------------------------------------------------------------------
class PrintJobManager:
    """Manages the lifecycle of print jobs, idempotency, and retries."""

    def __init__(self):
        self.template_engine = PrinterTemplateEngine()

    async def create_print_job(
        self,
        db: AsyncSession,
        tenant_id: uuid.UUID,
        job_type: str,
        template_name: str,
        printer_alias: str,
        payload_data: dict,
        idempotency_key: uuid.UUID | None = None,
        open_drawer: bool = False,
    ) -> PrintJob:
        """
        Creates an idempotent print job in database.
        Renders template to ESC/POS binary and stores as Base64.
        """
        if not idempotency_key:
            idempotency_key = uuid.uuid4()

        # Idempotency check: if job exists, return existing
        stmt = select(PrintJob).where(PrintJob.idempotency_key == idempotency_key)
        res = await db.execute(stmt)
        existing = res.scalar_one_or_none()
        if existing:
            return existing

        # Fetch printer brand dialect
        p_stmt = select(TenantPrinter).where(
            and_(TenantPrinter.tenant_id == tenant_id, TenantPrinter.alias == printer_alias)
        )
        p_res = await db.execute(p_stmt)
        printer = p_res.scalar_one_or_none()
        brand = printer.printer_brand if printer else "epson"

        # Render payload
        if template_name.upper() == "KOT":
            raw_bytes = self.template_engine.render_kot(payload_data, brand=brand)
        else:
            raw_bytes = self.template_engine.render_receipt(
                payload_data, brand=brand, open_drawer=open_drawer
            )

        payload_b64 = base64.b64encode(raw_bytes).decode("utf-8")
        now = datetime.now(timezone.utc)

        job = PrintJob(
            tenant_id=tenant_id,
            idempotency_key=idempotency_key,
            job_type=job_type,
            template_name=template_name,
            printer_alias=printer_alias,
            payload_b64=payload_b64,
            status="QUEUED",
            retry_count=0,
            created_at=now,
            expires_at=now + timedelta(hours=4),
        )
        db.add(job)
        await db.commit()
        await db.refresh(job)

        return job

    async def get_pending_jobs(
        self, db: AsyncSession, tenant_id: uuid.UUID
    ) -> list[PrintJob]:
        """Fetch pending queued print jobs for edge agent."""
        stmt = (
            select(PrintJob)
            .where(
                and_(
                    PrintJob.tenant_id == tenant_id,
                    PrintJob.status.in_(["QUEUED", "RETRYING"]),
                    PrintJob.expires_at > datetime.now(timezone.utc),
                )
            )
            .order_by(PrintJob.created_at.asc())
            .limit(50)
        )
        res = await db.execute(stmt)
        return list(res.scalars().all())

    async def acknowledge_job(
        self,
        db: AsyncSession,
        job_id: uuid.UUID,
        status: str,
        error_code: str | None = None,
        error_message: str | None = None,
    ) -> bool:
        """Update job status from edge agent report."""
        now = datetime.now(timezone.utc)
        values: dict[str, Any] = {"status": status}

        if status == "PRINTED":
            values["printed_at"] = now
        elif status == "FAILED":
            values["error_code"] = error_code
            values["error_message"] = error_message
        elif status == "SENT":
            values["sent_at"] = now

        stmt = update(PrintJob).where(PrintJob.id == job_id).values(**values)
        await db.execute(stmt)
        await db.commit()
        return True


print_job_manager = PrintJobManager()
