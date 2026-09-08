"""
POS Guest Billing Service — Tax Calculator, UPI QR, Bill Splitter, Thermal Receipt.

Handles restaurant guest checkout with:
  - GST Tax Computation (CGST 2.5% + SGST 2.5% for food, 18% for alcohol)
  - Dynamic UPI QR Code Generation
  - 3-Way Bill Splitting (Equal, By-Item, Custom)
  - ESC/POS 80mm Thermal Receipt Formatting
"""

import uuid
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import (
    Dish,
    GuestInvoice,
    BillSplit,
    Order,
    OrderItem,
    Tenant,
    InvoiceCounter,
)


# ---------------------------------------------------------------------------
# Tax Calculator
# ---------------------------------------------------------------------------
class TaxCalculator:
    """Indian GST tax computation for restaurant bills."""

    FOOD_CGST = Decimal("0.025")   # 2.5%
    FOOD_SGST = Decimal("0.025")   # 2.5%
    ALCOHOL_GST = Decimal("0.18")  # 18% flat

    @classmethod
    def calculate(
        cls,
        items: list[dict],
        service_charge_pct: Decimal = Decimal("5.00"),
    ) -> dict:
        """
        Calculate full tax breakdown for an order.

        Args:
            items: List of dicts with keys: subtotal (Decimal), is_alcohol (bool)
            service_charge_pct: Service charge percentage (0-10)

        Returns:
            Dict with subtotal, food_cgst, food_sgst, alcohol_tax,
            service_charge, total_amount.
        """
        food_subtotal = sum(
            i["subtotal"] for i in items if not i.get("is_alcohol", False)
        )
        alcohol_subtotal = sum(
            i["subtotal"] for i in items if i.get("is_alcohol", False)
        )
        subtotal = food_subtotal + alcohol_subtotal

        food_cgst = (food_subtotal * cls.FOOD_CGST).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        food_sgst = (food_subtotal * cls.FOOD_SGST).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        alcohol_tax = (alcohol_subtotal * cls.ALCOHOL_GST).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        service_charge = (
            subtotal * (service_charge_pct / Decimal("100"))
        ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        total = subtotal + food_cgst + food_sgst + alcohol_tax + service_charge

        return {
            "subtotal": subtotal,
            "food_subtotal": food_subtotal,
            "alcohol_subtotal": alcohol_subtotal,
            "food_cgst": food_cgst,
            "food_sgst": food_sgst,
            "alcohol_tax": alcohol_tax,
            "service_charge": service_charge,
            "service_charge_pct": service_charge_pct,
            "total_amount": total,
        }


# ---------------------------------------------------------------------------
# Dynamic UPI QR Generator
# ---------------------------------------------------------------------------
class UPIQRGenerator:
    """Generates UPI deep-link QR data for GPay / PhonePe / Paytm."""

    @staticmethod
    def generate_upi_string(
        merchant_upi_id: str,
        merchant_name: str,
        amount: Decimal,
        txn_note: str = "MenuKit AI Bill",
        txn_ref: Optional[str] = None,
    ) -> str:
        """
        Generate UPI payment deep-link string.

        Returns:
            UPI URL string like:
            upi://pay?pa=resto@upi&pn=SpicyBites&am=2640.00&tn=Table5Bill&tr=INV-001
        """
        ref = txn_ref or f"MK-{uuid.uuid4().hex[:8].upper()}"
        return (
            f"upi://pay?"
            f"pa={merchant_upi_id}"
            f"&pn={merchant_name.replace(' ', '%20')}"
            f"&am={amount:.2f}"
            f"&cu=INR"
            f"&tn={txn_note.replace(' ', '%20')}"
            f"&tr={ref}"
        )


# ---------------------------------------------------------------------------
# Bill Splitter
# ---------------------------------------------------------------------------
class BillSplitCalculator:
    """3-way bill splitting: Equal, By-Item, Custom."""

    @staticmethod
    def split_equal(total: Decimal, num_people: int) -> list[Decimal]:
        """Split bill equally among N people."""
        if num_people <= 0:
            raise ValueError("Number of people must be > 0")
        per_person = (total / num_people).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        shares = [per_person] * num_people
        # Adjust rounding difference on last person
        diff = total - sum(shares)
        shares[-1] += diff
        return shares

    @staticmethod
    def split_by_items(
        items: list[dict], assignments: dict[str, list[int]]
    ) -> dict[str, Decimal]:
        """
        Split by item assignment.

        Args:
            items: List of order items with 'subtotal' key
            assignments: Dict mapping payer_name -> list of item indices

        Returns:
            Dict mapping payer_name -> their total
        """
        result = {}
        for payer, indices in assignments.items():
            total = sum(items[i]["subtotal"] for i in indices if i < len(items))
            result[payer] = total
        return result

    @staticmethod
    def split_custom(
        total: Decimal, amounts: dict[str, Decimal]
    ) -> dict[str, Decimal]:
        """
        Custom amount split — validates total matches.

        Args:
            total: Invoice total
            amounts: Dict mapping payer_name -> amount

        Returns:
            Validated amounts dict

        Raises:
            ValueError if amounts don't match total
        """
        assigned = sum(amounts.values())
        if abs(assigned - total) > Decimal("0.01"):
            raise ValueError(
                f"Split amounts ({assigned}) don't match total ({total})"
            )
        return amounts


# ---------------------------------------------------------------------------
# Invoice Generation Service
# ---------------------------------------------------------------------------
class InvoiceService:
    """Generates and manages guest invoices."""

    @staticmethod
    async def generate_invoice(
        db: AsyncSession,
        tenant: Tenant,
        order_id: uuid.UUID,
    ) -> GuestInvoice:
        """Generate a tax invoice for an order."""
        # Load order with items and dish details
        result = await db.execute(
            select(Order)
            .options(selectinload(Order.items).selectinload(OrderItem.dish))
            .where(Order.id == order_id, Order.tenant_id == tenant.id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise ValueError(f"Order {order_id} not found")

        # Build item list for tax calculation
        tax_items = []
        for item in order.items:
            tax_items.append({
                "subtotal": item.subtotal,
                "is_alcohol": getattr(item.dish, "is_alcohol", False),
            })

        # Calculate taxes
        tax_result = TaxCalculator.calculate(
            tax_items,
            service_charge_pct=tenant.service_charge_pct,
        )

        # Generate thread-safe sequential invoice number with row lock
        counter_res = await db.execute(
            select(InvoiceCounter)
            .where(InvoiceCounter.tenant_id == tenant.id)
            .with_for_update()
        )
        counter = counter_res.scalar_one_or_none()
        if counter is None:
            counter = InvoiceCounter(tenant_id=tenant.id, last_number=0)
            db.add(counter)
            await db.flush()

        counter.last_number += 1
        invoice_number = f"INV-{tenant.slug.upper()[:6]}-{counter.last_number:06d}"

        invoice = GuestInvoice(
            tenant_id=tenant.id,
            order_id=order.id,
            invoice_number=invoice_number,
            subtotal=tax_result["subtotal"],
            food_cgst=tax_result["food_cgst"],
            food_sgst=tax_result["food_sgst"],
            alcohol_tax=tax_result["alcohol_tax"],
            service_charge=tax_result["service_charge"],
            total_amount=tax_result["total_amount"],
            status="PENDING",
        )
        db.add(invoice)
        await db.flush()

        # Automatic Hardware Receipt Print Job Dispatch
        try:
            from app.services.print_service import print_job_manager
            from app.api.v1.print_gateway import print_hub

            receipt_data = {
                "restaurant_name": tenant.name,
                "address": tenant.address or "",
                "phone": getattr(tenant, "phone", "") or "",
                "gstin": getattr(tenant, "gstin", "") or "",
                "invoice_number": invoice.invoice_number,
                "table_number": f"Table {order.table_number}" if order.table_number else "Takeaway",
                "payment_mode": getattr(order, "payment_method", "CASH") or "CASH",
                "subtotal": float(invoice.subtotal),
                "cgst": float(invoice.food_cgst),
                "sgst": float(invoice.food_sgst),
                "grand_total": float(invoice.total_amount),
                "items": [
                    {
                        "name": item.dish.name if item.dish else "Item",
                        "quantity": item.quantity,
                        "rate": float(item.unit_price),
                        "amount": float(item.subtotal),
                    }
                    for item in order.items
                ],
            }
            open_drawer = (getattr(order, "payment_method", "CASH") or "CASH").upper() == "CASH"
            print_job = await print_job_manager.create_print_job(
                db=db,
                tenant_id=tenant.id,
                job_type="RECEIPT",
                template_name="RECEIPT",
                printer_alias="cashier-1",
                payload_data=receipt_data,
                open_drawer=open_drawer,
            )
            await print_hub.dispatch_job(tenant.id, print_job)
        except Exception:
            pass

        return invoice

    @staticmethod
    async def create_bill_splits(
        db: AsyncSession,
        invoice_id: uuid.UUID,
        split_type: str,
        splits: list[dict],
    ) -> list[BillSplit]:
        """Create bill split records."""
        bill_splits = []
        for s in splits:
            bs = BillSplit(
                invoice_id=invoice_id,
                split_type=split_type,
                payer_name=s["payer_name"],
                amount=s["amount"],
                payment_method=s.get("payment_method"),
            )
            db.add(bs)
            bill_splits.append(bs)
        await db.flush()
        return bill_splits


# ---------------------------------------------------------------------------
# Thermal Receipt Formatter (ESC/POS 80mm)
# ---------------------------------------------------------------------------
class ThermalReceiptFormatter:
    """Format bill data for 80mm thermal printer (ESC/POS compatible)."""

    LINE_WIDTH = 42  # Characters per line for 80mm paper

    @classmethod
    def format_receipt(
        cls,
        restaurant_name: str,
        invoice: GuestInvoice,
        items: list[dict],
        table_label: str = "Table",
    ) -> str:
        """Generate plain-text receipt string for thermal printing."""
        sep = "─" * cls.LINE_WIDTH
        lines = []

        # Header
        lines.append(restaurant_name.center(cls.LINE_WIDTH))
        lines.append(sep)
        lines.append(f"Invoice: {invoice.invoice_number}")
        lines.append(f"Date: {invoice.created_at.strftime('%d/%m/%Y %I:%M %p')}")
        lines.append(f"Table: {table_label}")
        lines.append(sep)

        # Items
        lines.append(f"{'Item':<22} {'Qty':>3} {'Amount':>10}")
        lines.append(sep)
        for item in items:
            name = item["name"][:22]
            qty = str(item["qty"])
            amt = f"₹{item['subtotal']:,.2f}"
            lines.append(f"{name:<22} {qty:>3} {amt:>10}")

        lines.append(sep)

        # Tax breakdown
        lines.append(f"{'Subtotal:':<28} {'₹' + str(invoice.subtotal):>13}")
        if invoice.food_cgst > 0:
            lines.append(f"{'CGST (2.5%):':<28} {'₹' + str(invoice.food_cgst):>13}")
        if invoice.food_sgst > 0:
            lines.append(f"{'SGST (2.5%):':<28} {'₹' + str(invoice.food_sgst):>13}")
        if invoice.alcohol_tax > 0:
            lines.append(f"{'Alcohol Tax (18%):':<28} {'₹' + str(invoice.alcohol_tax):>13}")
        if invoice.service_charge > 0:
            lines.append(f"{'Service Charge:':<28} {'₹' + str(invoice.service_charge):>13}")

        lines.append(sep)
        lines.append(f"{'TOTAL:':<28} {'₹' + str(invoice.total_amount):>13}")
        lines.append(sep)

        # Footer
        lines.append("Thank you for dining with us!".center(cls.LINE_WIDTH))
        lines.append("Powered by MenuKit AI".center(cls.LINE_WIDTH))
        lines.append("")

        return "\n".join(lines)
