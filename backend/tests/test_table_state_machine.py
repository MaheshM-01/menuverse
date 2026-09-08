"""
Unit Tests for Aggregate Table State Machine (Audit Gap C7).
Tests compute_aggregate_table_status logic without requiring DB queries.
"""

import pytest
from app.services.table_service import compute_aggregate_table_status


class MockSession:
    def __init__(self, status="ACTIVE"):
        self.status = status


class MockOrder:
    def __init__(self, status="CONFIRMED"):
        self.status = status


def test_no_sessions_returns_empty():
    assert compute_aggregate_table_status([], []) == "EMPTY"


def test_active_browsing_sessions_no_orders():
    sessions = [MockSession("ACTIVE"), MockSession("ACTIVE")]
    assert compute_aggregate_table_status(sessions, []) == "OCCUPIED_BROWSING"


def test_any_order_cooking_returns_food_cooking():
    sessions = [MockSession("ACTIVE")]
    orders = [MockOrder("COOKING")]
    assert compute_aggregate_table_status(sessions, orders) == "FOOD_COOKING"


def test_served_orders_returns_food_served():
    sessions = [MockSession("ACTIVE")]
    orders = [MockOrder("SERVED")]
    assert compute_aggregate_table_status(sessions, orders) == "FOOD_SERVED"


def test_served_order_with_bill_requested_returns_awaiting_payment():
    sessions = [MockSession("BILL_REQUESTED")]
    orders = [MockOrder("SERVED")]
    assert compute_aggregate_table_status(sessions, orders) == "AWAITING_PAYMENT"


def test_all_sessions_paid_returns_cleaning():
    sessions = [MockSession("PAID"), MockSession("PAID")]
    orders = [MockOrder("PAID")]
    assert compute_aggregate_table_status(sessions, orders) == "CLEANING"


def test_one_paid_one_still_dining_stays_occupied():
    # Stranger A paid, Stranger B is still eating served food
    sessions = [MockSession("PAID"), MockSession("ACTIVE")]
    orders = [MockOrder("PAID"), MockOrder("SERVED")]
    assert compute_aggregate_table_status(sessions, orders) == "FOOD_SERVED"
