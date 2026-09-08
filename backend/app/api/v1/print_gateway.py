"""
Print Gateway — WebSocket Hub for LAN Edge Print Agents & Admin Printer Management REST API.
"""

import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel
from sqlalchemy import select, and_, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db
from app.db.models import Admin, PrintJob, TenantPrinter
from app.db.session import async_session_factory
from app.services.print_service import print_job_manager

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/print", tags=["Hardware Printing"])


# ---------------------------------------------------------------------------
# In-Memory WebSocket Agent Connection Manager
# ---------------------------------------------------------------------------
class PrintAgentHub:
    def __init__(self):
        # tenant_id -> set of active WebSockets
        self.active_agents: dict[uuid.UUID, set[WebSocket]] = {}

    async def connect(self, tenant_id: uuid.UUID, websocket: WebSocket):
        await websocket.accept()
        if tenant_id not in self.active_agents:
            self.active_agents[tenant_id] = set()
        self.active_agents[tenant_id].add(websocket)
        logger.info(f"Print Agent connected for tenant {tenant_id}")

    def disconnect(self, tenant_id: uuid.UUID, websocket: WebSocket):
        if tenant_id in self.active_agents:
            self.active_agents[tenant_id].discard(websocket)
            if not self.active_agents[tenant_id]:
                del self.active_agents[tenant_id]
        logger.info(f"Print Agent disconnected for tenant {tenant_id}")

    def is_agent_online(self, tenant_id: uuid.UUID) -> bool:
        return bool(self.active_agents.get(tenant_id))

    async def dispatch_job(self, tenant_id: uuid.UUID, job: PrintJob) -> bool:
        """Push a print job payload directly to connected agent(s)."""
        sockets = self.active_agents.get(tenant_id)
        if not sockets:
            return False

        message = json.dumps({
            "action": "print_job",
            "job_id": str(job.id),
            "idempotency_key": str(job.idempotency_key),
            "job_type": job.job_type,
            "template_name": job.template_name,
            "printer_alias": job.printer_alias,
            "payload_b64": job.payload_b64,
        })

        sent = False
        dead_sockets = set()
        for ws in sockets:
            try:
                await ws.send_text(message)
                sent = True
            except Exception:
                dead_sockets.add(ws)

        for ws in dead_sockets:
            self.disconnect(tenant_id, ws)

        return sent


print_hub = PrintAgentHub()


# ---------------------------------------------------------------------------
# WebSocket Endpoint for On-Premise Edge Print Daemon
# ---------------------------------------------------------------------------
@router.websocket("/ws/agent/{tenant_id}")
async def print_agent_websocket(websocket: WebSocket, tenant_id: uuid.UUID):
    """
    Persistent outbound WebSocket established by on-prem edge daemon:
    - Bypasses NAT/firewalls
    - Drains queued jobs immediately
    - Processes execution ACKs & status telemetry
    """
    await print_hub.connect(tenant_id, websocket)

    # Immediately drain pending queued jobs on connect
    try:
        async with async_session_factory() as db:
            pending_jobs = await print_job_manager.get_pending_jobs(db, tenant_id)
            for job in pending_jobs:
                await print_hub.dispatch_job(tenant_id, job)
                job.status = "SENT"
                job.sent_at = datetime.now(timezone.utc)
            await db.commit()
    except Exception as drain_err:
        logger.error(f"Error draining queued print jobs: {drain_err}")

    try:
        while True:
            raw_msg = await websocket.receive_text()
            try:
                data = json.loads(raw_msg)
                action = data.get("action")

                if action == "ack":
                    # Job execution acknowledgment
                    job_id = uuid.UUID(data.get("job_id"))
                    job_status = data.get("status", "PRINTED")
                    err_code = data.get("error_code")
                    err_msg = data.get("error_message")

                    async with async_session_factory() as db:
                        await print_job_manager.acknowledge_job(
                            db, job_id, job_status, err_code, err_msg
                        )

                elif action == "telemetry":
                    # Real-time printer status update (ONLINE / PAPER_OUT / ERROR)
                    alias = data.get("alias")
                    p_status = data.get("status", "ONLINE")
                    raw_telemetry = data.get("raw")

                    async with async_session_factory() as db:
                        stmt = (
                            select(TenantPrinter)
                            .where(
                                and_(
                                    TenantPrinter.tenant_id == tenant_id,
                                    TenantPrinter.alias == alias,
                                )
                            )
                        )
                        res = await db.execute(stmt)
                        p = res.scalar_one_or_none()
                        if p:
                            p.last_status = {"status": p_status, "detail": raw_telemetry}
                            p.last_status_at = datetime.now(timezone.utc)
                            await db.commit()

                elif action == "ping":
                    await websocket.send_text(json.dumps({"action": "pong"}))

            except Exception as msg_err:
                logger.error(f"Error processing agent message: {msg_err}")

    except WebSocketDisconnect:
        print_hub.disconnect(tenant_id, websocket)
    except Exception as e:
        logger.error(f"Agent websocket exception: {e}")
        print_hub.disconnect(tenant_id, websocket)


# ---------------------------------------------------------------------------
# REST Schemas
# ---------------------------------------------------------------------------
class TenantPrinterCreate(BaseModel):
    alias: str
    printer_ip: str
    printer_port: int = 9100
    printer_model: str | None = None
    printer_brand: str = "epson"  # epson, bixolon, star, tvs, generic
    job_types: list[str] = ["KOT", "RECEIPT"]


class TenantPrinterResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    alias: str
    printer_ip: str
    printer_port: int
    printer_model: str | None
    printer_brand: str
    job_types: list[str]
    is_active: bool
    last_status: dict | None = None
    last_status_at: datetime | None = None

    model_config = {"from_attributes": True}


class PrintJobResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    idempotency_key: uuid.UUID
    job_type: str
    template_name: str
    printer_alias: str
    status: str
    retry_count: int
    error_code: str | None = None
    error_message: str | None = None
    created_at: datetime
    sent_at: datetime | None = None
    printed_at: datetime | None = None

    model_config = {"from_attributes": True}


class ManualPrintRequest(BaseModel):
    job_type: str  # KOT, RECEIPT
    template_name: str = "KOT"
    printer_alias: str
    payload_data: dict
    open_drawer: bool = False


# ---------------------------------------------------------------------------
# Admin REST Endpoints
# ---------------------------------------------------------------------------

@router.get("/status")
async def get_print_agent_status(admin: Admin = Depends(get_current_admin)):
    """Check if on-prem edge print daemon is actively connected via WebSocket."""
    online = print_hub.is_agent_online(admin.tenant_id)
    return {
        "tenant_id": str(admin.tenant_id),
        "agent_online": online,
        "mode": "EDGE_DAEMON_WEBSOCKET",
    }


@router.get("/printers", response_model=list[TenantPrinterResponse])
async def list_printers(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """List configured printers for the restaurant."""
    stmt = (
        select(TenantPrinter)
        .where(TenantPrinter.tenant_id == admin.tenant_id)
        .order_by(TenantPrinter.alias)
    )
    res = await db.execute(stmt)
    return list(res.scalars().all())


@router.post("/printers", response_model=TenantPrinterResponse, status_code=status.HTTP_201_CREATED)
async def create_printer(
    body: TenantPrinterCreate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Register a new LAN thermal printer."""
    printer = TenantPrinter(
        tenant_id=admin.tenant_id,
        alias=body.alias,
        printer_ip=body.printer_ip,
        printer_port=body.printer_port,
        printer_model=body.printer_model,
        printer_brand=body.printer_brand.lower(),
        job_types=body.job_types,
        is_active=True,
    )
    db.add(printer)
    await db.commit()
    await db.refresh(printer)
    return printer


@router.delete("/printers/{printer_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_printer(
    printer_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Delete a configured printer."""
    stmt = delete(TenantPrinter).where(
        and_(TenantPrinter.id == printer_id, TenantPrinter.tenant_id == admin.tenant_id)
    )
    await db.execute(stmt)
    await db.commit()
    return None


@router.get("/jobs", response_model=list[PrintJobResponse])
async def list_print_jobs(
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """List recent hardware print jobs and their real-time execution states."""
    stmt = (
        select(PrintJob)
        .where(PrintJob.tenant_id == admin.tenant_id)
        .order_by(PrintJob.created_at.desc())
        .limit(limit)
    )
    res = await db.execute(stmt)
    return list(res.scalars().all())


@router.post("/jobs", response_model=PrintJobResponse, status_code=status.HTTP_201_CREATED)
async def dispatch_manual_print(
    body: ManualPrintRequest,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Manually dispatch a test or on-demand print job."""
    job = await print_job_manager.create_print_job(
        db=db,
        tenant_id=admin.tenant_id,
        job_type=body.job_type,
        template_name=body.template_name,
        printer_alias=body.printer_alias,
        payload_data=body.payload_data,
        open_drawer=body.open_drawer,
    )

    # Immediately push to connected agent if online
    dispatched = await print_hub.dispatch_job(admin.tenant_id, job)
    if dispatched:
        job.status = "SENT"
        job.sent_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(job)

    return job


@router.post("/jobs/{job_id}/retry", response_model=PrintJobResponse)
async def retry_print_job(
    job_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Retry a failed or timed-out print job."""
    stmt = select(PrintJob).where(
        and_(PrintJob.id == job_id, PrintJob.tenant_id == admin.tenant_id)
    )
    res = await db.execute(stmt)
    job = res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Print job not found")

    job.status = "RETRYING"
    job.retry_count += 1
    job.error_code = None
    job.error_message = None

    dispatched = await print_hub.dispatch_job(admin.tenant_id, job)
    if dispatched:
        job.status = "SENT"
        job.sent_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(job)
    return job

@router.post("/jobs/retry-all")
async def retry_all_failed_jobs(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Mass-retry all failed or expired print jobs for the tenant."""
    stmt = (
        update(PrintJob)
        .where(
            and_(
                PrintJob.tenant_id == admin.tenant_id,
                PrintJob.status.in_(["FAILED", "EXPIRED"]),
            )
        )
        .values(
            status="QUEUED",
            retry_count=PrintJob.retry_count + 1,
            error_code=None,
            error_message=None,
        )
    )
    res = await db.execute(stmt)
    await db.commit()
    return {"message": f"Reset {res.rowcount} failed jobs to QUEUED for reprint"}
