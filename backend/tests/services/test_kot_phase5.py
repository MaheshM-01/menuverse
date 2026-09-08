"""
Unit tests for KOT Phase 5: Thermal Printer Formatting, Failover, and Digital Degradation.
"""

import pytest
from unittest.mock import AsyncMock, patch

from app.services.print_service import KOTFormatter, KOTPrintService


def test_kot_formatter_escpos_bytes():
    """Verify generated ESC/POS bytes contain table, items, and allergy tags."""
    ticket_data = {
        "table_number": "12",
        "ticket_number": 44,
        "station_name": "Hot Kitchen",
        "server_name": "Emma",
        "time_str": "19:45",
        "items": [
            {
                "name": "Pan-Seared Salmon",
                "qty": 2,
                "modifiers": ["No Butter"],
                "allergy": "DAIRY",
            }
        ],
    }

    raw_bytes = KOTFormatter.format_kot(ticket_data)
    assert isinstance(raw_bytes, bytes)
    assert b"TABLE: 12" in raw_bytes
    assert b"TICKET #44" in raw_bytes
    assert b"Pan-Seared Salmon" in raw_bytes
    assert b"DAIRY" in raw_bytes
    assert len(raw_bytes) > 50


@pytest.mark.asyncio
async def test_printer_failover_to_backup():
    """Verify that when primary printer is unreachable, job fails over to backup printer."""
    service = KOTPrintService()
    ticket_data = {"table_number": "05", "ticket_number": 10, "items": []}

    mock_writer = AsyncMock()

    # Primary fails (raises Exception), Backup succeeds
    async def mock_open_connection(ip, port):
        if ip == "192.168.1.100":
            raise ConnectionRefusedError("Printer port closed")
        return AsyncMock(), mock_writer

    with patch("asyncio.open_connection", side_effect=mock_open_connection):
        result = await service.print_ticket(
            ticket_data=ticket_data,
            primary_ip="192.168.1.100",
            backup_ip="192.168.1.200",
        )

        assert result["status"] == "printed_backup"
        assert "192.168.1.200" in result["printer"]


@pytest.mark.asyncio
async def test_printer_degraded_digital_mode():
    """Verify that when all printers are down, system degrades to digital_only mode."""
    service = KOTPrintService()
    ticket_data = {"table_number": "05", "ticket_number": 10, "items": []}

    with patch("asyncio.open_connection", side_effect=ConnectionRefusedError("Offline")):
        result = await service.print_ticket(
            ticket_data=ticket_data,
            primary_ip="192.168.1.100",
            backup_ip="192.168.1.200",
        )

        assert result["status"] == "digital_only"
