"""
Hardware ESC/POS Driver — Socket TCP (Port 9100), USB, and Mock Drivers.
"""

import base64
import socket
import logging
from typing import Any

logger = logging.getLogger(__name__)


class ESCPOSDriver:
    @staticmethod
    def print_raw_socket(ip: str, port: int, raw_bytes: bytes, timeout_sec: float = 3.0) -> bool:
        """Send raw ESC/POS bytes directly over TCP port 9100."""
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(timeout_sec)
        try:
            s.connect((ip, port))
            s.sendall(raw_bytes)
            return True
        finally:
            s.close()

    @staticmethod
    def print_job(printer_config: dict[str, Any], payload_b64: str) -> tuple[bool, str | None]:
        """Dispatch print payload to configured printer."""
        raw_bytes = base64.b64decode(payload_b64)
        p_type = printer_config.get("type", "network")

        if p_type == "mock":
            logger.info(f"[MOCK PRINTER: {printer_config.get('alias')}] Printed {len(raw_bytes)} bytes successfully!")
            return True, None

        if p_type == "network":
            ip = printer_config.get("ip")
            port = printer_config.get("port", 9100)
            if not ip:
                return False, "Printer IP missing"
            try:
                ESCPOSDriver.print_raw_socket(ip, port, raw_bytes)
                return True, None
            except Exception as e:
                return False, f"Socket print error: {e}"

        return False, f"Unsupported printer type: {p_type}"
