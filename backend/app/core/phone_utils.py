"""
Phone Utilities — E.164 Normalization and Validation.
Ensures uniform phone storage across tenants and eliminates duplicate keys.
"""

import re
from fastapi import HTTPException, status


def normalize_phone_e164(phone: str, default_country: str = "IN") -> str:
    """
    Normalize raw phone number to E.164 standard.
    Examples:
      '9876543210' -> '+919876543210'
      '09876543210' -> '+919876543210'
      '+91 98765 43210' -> '+919876543210'
      '+1 (555) 234-5678' -> '+15552345678'
    """
    if not phone:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Phone number is required",
        )

    # Strip whitespace, hyphens, parentheses, and dots
    cleaned = re.sub(r"[\s\-\(\)\.]", "", phone.strip())

    # If already starts with '+'
    if cleaned.startswith("+"):
        digits_only = cleaned[1:]
        if not digits_only.isdigit() or len(digits_only) < 7 or len(digits_only) > 15:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid international phone number: '{phone}'",
            )
        return cleaned

    # Strip single leading zero (common in local dial format)
    if cleaned.startswith("0") and len(cleaned) == 11:
        cleaned = cleaned[1:]

    # Default handling for India (10-digit mobile)
    if default_country.upper() == "IN":
        if len(cleaned) == 10 and cleaned.isdigit():
            return f"+91{cleaned}"
        elif len(cleaned) == 12 and cleaned.startswith("91") and cleaned.isdigit():
            return f"+{cleaned}"

    # General fallback: if all digits between 10 and 15
    if cleaned.isdigit() and 10 <= len(cleaned) <= 15:
        if default_country.upper() == "IN":
            return f"+91{cleaned[-10:]}"
        return f"+{cleaned}"

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail=f"Invalid phone number format: '{phone}'. Please provide a valid 10-digit mobile number.",
    )
