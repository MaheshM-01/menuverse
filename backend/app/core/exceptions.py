"""
Domain Exception Classes for MenuKit AI Billing System.
"""


class BillingSystemError(Exception):
    """Base class for all billing domain errors."""
    pass


class IdempotencyConflictError(BillingSystemError):
    """Raised when a duplicate request is processing or processed."""
    pass


class InvalidPaymentStateError(BillingSystemError):
    """Raised when a payment state transition is invalid."""
    pass


class CashShiftRequiredError(BillingSystemError):
    """Raised when staff attempts a cash payment without an open cash shift."""
    pass


class InsufficientStockError(BillingSystemError):
    """Raised when item inventory is insufficient for order fulfillment."""
    pass
