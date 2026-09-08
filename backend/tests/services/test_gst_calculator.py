"""
Unit tests for Indian GST Tax Calculator.
"""

from decimal import Decimal
from app.services.billing_service import TaxCalculator


def test_gst_food_only():
    items = [{"subtotal": Decimal("1000.00"), "is_alcohol": False}]
    res = TaxCalculator.calculate(items, service_charge_pct=Decimal("5.00"))

    assert res["subtotal"] == Decimal("1000.00")
    assert res["food_cgst"] == Decimal("25.00")  # 2.5%
    assert res["food_sgst"] == Decimal("25.00")  # 2.5%
    assert res["alcohol_tax"] == Decimal("0.00")
    assert res["service_charge"] == Decimal("50.00")  # 5%
    assert res["total_amount"] == Decimal("1100.00")


def test_gst_alcohol_and_food():
    items = [
        {"subtotal": Decimal("1000.00"), "is_alcohol": False},
        {"subtotal": Decimal("500.00"), "is_alcohol": True},
    ]
    res = TaxCalculator.calculate(items, service_charge_pct=Decimal("0.00"))

    assert res["food_cgst"] == Decimal("25.00")  # 2.5% of 1000
    assert res["food_sgst"] == Decimal("25.00")  # 2.5% of 1000
    assert res["alcohol_tax"] == Decimal("90.00")  # 18% of 500
    assert res["total_amount"] == Decimal("1640.00")  # 1500 + 50 + 90
