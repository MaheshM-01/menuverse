"""
Local SQLite Store-and-Forward Print Queue.
Ensures zero print loss even during cloud WebSocket disconnects.
"""

import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any


class LocalPrintQueue:
    def __init__(self, db_path: str = "local_print_queue.db"):
        self.db_path = db_path
        self._init_db()

    def _get_conn(self):
        return sqlite3.connect(self.db_path)

    def _init_db(self):
        with self._get_conn() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS queue_jobs (
                    job_id TEXT PRIMARY KEY,
                    idempotency_key TEXT UNIQUE,
                    printer_alias TEXT NOT NULL,
                    payload_b64 TEXT NOT NULL,
                    status TEXT NOT NULL,
                    retry_count INTEGER DEFAULT 0,
                    error_message TEXT,
                    created_at TIMESTAMP,
                    printed_at TIMESTAMP
                )
            """)
            conn.commit()

    def enqueue(self, job_id: str, idempotency_key: str, printer_alias: str, payload_b64: str) -> bool:
        """Enqueue job if not already present (idempotent)."""
        now = datetime.now(timezone.utc).isoformat()
        try:
            with self._get_conn() as conn:
                conn.execute("""
                    INSERT INTO queue_jobs (job_id, idempotency_key, printer_alias, payload_b64, status, retry_count, created_at)
                    VALUES (?, ?, ?, ?, 'QUEUED', 0, ?)
                """, (job_id, idempotency_key, printer_alias, payload_b64, now))
                conn.commit()
            return True
        except sqlite3.IntegrityError:
            # Already enqueued
            return False

    def get_pending_jobs(self, limit: int = 10) -> list[dict[str, Any]]:
        with self._get_conn() as conn:
            conn.row_factory = sqlite3.Row
            cur = conn.execute("""
                SELECT * FROM queue_jobs 
                WHERE status IN ('QUEUED', 'RETRYING') 
                ORDER BY created_at ASC LIMIT ?
            """, (limit,))
            return [dict(row) for row in cur.fetchall()]

    def mark_printed(self, job_id: str):
        now = datetime.now(timezone.utc).isoformat()
        with self._get_conn() as conn:
            conn.execute("""
                UPDATE queue_jobs SET status = 'PRINTED', printed_at = ? WHERE job_id = ?
            """, (now, job_id))
            conn.commit()

    def mark_failed(self, job_id: str, error_message: str):
        with self._get_conn() as conn:
            conn.execute("""
                UPDATE queue_jobs 
                SET status = 'RETRYING', retry_count = retry_count + 1, error_message = ? 
                WHERE job_id = ?
            """, (error_message, job_id))
            conn.commit()
