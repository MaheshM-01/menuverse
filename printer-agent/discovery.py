"""
LAN Printer Auto-Discovery via Subnet Port 9100 Scanning & ESC/POS ID query.
"""

import socket
import ipaddress
import logging

logger = logging.getLogger(__name__)


class LANPrinterDiscovery:
    @staticmethod
    def scan_subnet(base_subnet: str = "192.168.1.0/24", timeout_sec: float = 0.2) -> list[dict]:
        """Scans subnet for open TCP 9100 ports."""
        found = []
        network = ipaddress.ip_network(base_subnet, strict=False)

        for host in network.hosts():
            ip_str = str(host)
            s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            s.settimeout(timeout_sec)
            try:
                res = s.connect_ex((ip_str, 9100))
                if res == 0:
                    found.append({
                        "ip": ip_str,
                        "port": 9100,
                        "type": "network",
                    })
            except Exception:
                pass
            finally:
                s.close()

        return found
