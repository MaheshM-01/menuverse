"""
On-Premise Edge Print Daemon.
Maintains outbound WebSocket to Cloud Print Gateway, drains local queue,
and drives LAN thermal printers.
"""

import asyncio
import json
import logging
import os
import sys
import yaml
from pathlib import Path

from escpos_driver import ESCPOSDriver
from local_queue import LocalPrintQueue
from printer_status import PrinterStatusChecker

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("PrintAgent")


class PrintAgentDaemon:
    def __init__(self, config_path: str = "config.yaml"):
        with open(config_path, "r", encoding="utf-8") as f:
            self.config = yaml.safe_load(f)

        self.tenant_id = self.config.get("tenant_id")
        self.server_url = f"{self.config.get('server_url')}/{self.tenant_id}"
        self.printers_map = {p["alias"]: p for p in self.config.get("printers", [])}
        self.local_queue = LocalPrintQueue(self.config.get("local_queue_db", "local_print_queue.db"))
        self.running = True

    async def execute_job(self, job_data: dict) -> tuple[bool, str | None]:
        """Print via driver and update local queue."""
        job_id = job_data["job_id"]
        alias = job_data.get("printer_alias")
        p_cfg = self.printers_map.get(alias)

        if not p_cfg:
            # Fallback to first printer or mock
            p_cfg = next(iter(self.printers_map.values()), {"type": "mock", "alias": "default"})

        success, err = ESCPOSDriver.print_job(p_cfg, job_data["payload_b64"])
        if success:
            self.local_queue.mark_printed(job_id)
            logger.info(f"[JOB PRINTED] Job ID: {job_id} on {alias}")
        else:
            self.local_queue.mark_failed(job_id, err or "Print failed")
            logger.error(f"[JOB FAILED] Job ID: {job_id} on {alias}: {err}")

        return success, err

    async def drain_local_queue(self, ws=None):
        """Process any pending local jobs."""
        pending = self.local_queue.get_pending_jobs(limit=5)
        for job in pending:
            success, err = await self.execute_job(job)
            if ws and success:
                try:
                    await ws.send(json.dumps({
                        "action": "ack",
                        "job_id": job["job_id"],
                        "status": "PRINTED",
                    }))
                except Exception:
                    pass

    async def run(self):
        """Main daemon loop."""
        import websockets

        logger.info(f"Starting Edge Print Daemon for Tenant: {self.tenant_id}")
        logger.info(f"Target WebSocket: {self.server_url}")
        logger.info(f"Loaded {len(self.printers_map)} configured printer(s)")

        while self.running:
            try:
                logger.info("Connecting to Cloud Print Gateway...")
                async with websockets.connect(self.server_url) as ws:
                    logger.info("WebSocket connected! Listening for print jobs...")

                    # Drain any offline queued jobs
                    await self.drain_local_queue(ws)

                    while self.running:
                        try:
                            msg = await asyncio.wait_for(ws.recv(), timeout=30.0)
                            data = json.loads(msg)

                            if data.get("action") == "print_job":
                                job_id = data["job_id"]
                                # Store-and-forward into local SQLite queue first
                                self.local_queue.enqueue(
                                    job_id=job_id,
                                    idempotency_key=data.get("idempotency_key", job_id),
                                    printer_alias=data.get("printer_alias", "default"),
                                    payload_b64=data["payload_b64"],
                                )

                                # Execute immediately
                                success, err = await self.execute_job(data)

                                # Send ACK back to cloud
                                ack = {
                                    "action": "ack",
                                    "job_id": job_id,
                                    "status": "PRINTED" if success else "FAILED",
                                    "error_message": err,
                                }
                                await ws.send(json.dumps(ack))

                        except asyncio.TimeoutError:
                            # Send heartbeat ping
                            await ws.send(json.dumps({"action": "ping"}))

            except Exception as e:
                logger.warning(f"Connection lost ({e}). Reconnecting in 5 seconds...")
                # While disconnected from cloud, keep draining local queue if needed
                await self.drain_local_queue()
                await asyncio.sleep(5)


if __name__ == "__main__":
    daemon = PrintAgentDaemon()
    try:
        asyncio.run(daemon.run())
    except KeyboardInterrupt:
        logger.info("Daemon stopped by user.")
