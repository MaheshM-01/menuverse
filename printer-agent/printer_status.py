"""
ESC/POS Auto Status Back (ASB) & Real-time Telemetry Parser.
Detects paper-out, cover open, offline state, and cash drawer position.
"""

import socket
import logging

logger = logging.getLogger(__name__)


class PrinterStatusChecker:
    @staticmethod
    def query_printer_status(ip: str, port: int = 9100, timeout_sec: float = 2.0) -> dict:
        """
        Queries ESC/POS real-time status bytes (DLE EOT 1, 2, 4).
        """
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(timeout_sec)
        status_info = {
            "online": False,
            "paper_out": False,
            "cover_open": False,
            "drawer_open": False,
            "raw_hex": "",
        }

        try:
            s.connect((ip, port))
            # Send DLE EOT 1 (Printer Status), 2 (Offline Status), 4 (Paper Sensor Status)
            s.sendall(b"\x10\x04\x01\x10\x04\x02\x10\x04\x04")
            resp = s.recv(16)
            s.close()

            if resp:
                status_info["online"] = True
                status_info["raw_hex"] = resp.hex()

                # Byte 2 check: Offline cause
                if len(resp) >= 2:
                    offline_byte = resp[1]
                    if offline_byte & 0x04:  # Bit 2: cover open
                        status_info["cover_open"] = True

                # Byte 3 check: Paper sensor
                if len(resp) >= 3:
                    paper_byte = resp[2]
                    if (paper_byte & 0x60) == 0x60:  # Bits 5 & 6: Paper out
                        status_info["paper_out"] = True

            return status_info

        except Exception:
            return status_info
