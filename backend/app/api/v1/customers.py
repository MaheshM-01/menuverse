"""Customer registration and session endpoints."""

from decimal import Decimal
import json
import uuid

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_db, get_redis
from app.core.tenant import resolve_tenant_from_request
from app.db.models import Customer, Order, Table
from app.schemas.customer_schema import CustomerRegister, CustomerResponse
from app.schemas.customer_auth_schema import (
    TablePinVerifyRequest,
    TablePinVerifyResponse,
    SendOtpRequest,
    SendOtpResponse,
    VerifyOtpRequest,
    VerifyOtpResponse,
    ClaimCodeRecoveryRequest,
    ClaimCodeRecoveryResponse,
)
from app.core.phone_utils import normalize_phone_e164
from app.core.pin_security import (
    generate_pin_token,
    check_and_increment_pin_ip_rate_limit,
    record_failed_pin_attempt,
    reset_pin_rate_limit,
    verify_table_pin_constant_time,
)
from app.services.otp_service import OtpService
from app.services import customer_service

router = APIRouter(prefix="/customers", tags=["Customers"])


@router.post("/register", response_model=CustomerResponse, status_code=status.HTTP_201_CREATED)
async def register_customer(
    body: CustomerRegister,
    request: Request,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """
    Register a new customer session or resume an active session for the same device at this table.
    Binds to table, marks table OCCUPIED_BROWSING (if EMPTY).
    """
    tenant = await resolve_tenant_from_request(request, db)
    tenant_id = tenant.id if tenant else None

    try:
        customer = await customer_service.register_customer(
            db=db,
            name=body.name,
            table_id=body.table_id,
            phone=body.phone,
            order_mode=body.order_mode,
            device_token=body.device_token,
            qr_token=body.qr_token,
            tenant_id=tenant_id,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Cache session in Redis for fast lookup
    if redis:
        try:
            await redis.hset(
                f"customer:{customer.session_token}",
                mapping={
                    "customer_id": str(customer.id),
                    "name": customer.name,
                    "table_id": str(customer.table_id or 0),
                    "tenant_id": str(customer.tenant_id or ""),
                },
            )
            await redis.expire(f"customer:{customer.session_token}", 43200)  # 12h TTL

            # Publish table status update for manager dashboard if bound to a table
            if customer.table_id:
                t_id = str(customer.tenant_id) if customer.tenant_id else ""
                status_payload = json.dumps({
                    "event": "table_status",
                    "table_id": customer.table_id,
                    "status": "OCCUPIED_BROWSING",
                    "customer_name": customer.name,
                })
                if t_id:
                    await redis.publish(f"ws:{t_id}:admin/crowd", status_payload)
                await redis.publish("ws:admin/crowd", status_payload)
        except Exception:
            pass

    return CustomerResponse(
        customer_id=customer.id,
        session_token=customer.session_token,
        name=customer.name,
        table_id=customer.table_id,
        status=customer.status,
        expires_at=customer.expires_at,
    )


@router.get("/me", response_model=CustomerResponse)
async def get_current_session(
    request: Request,
    x_session_token: str | None = Header(None, alias="X-Session-Token"),
    session_token: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Get caller's current session profile."""
    token = x_session_token or session_token
    if not token:
        raise HTTPException(status_code=401, detail="Session token required")

    customer = await customer_service.get_customer_by_session(db, token)
    if not customer:
        raise HTTPException(status_code=404, detail="Active customer session not found")

    tenant_slug_header = request.headers.get("X-Tenant-Slug")
    tenant_id_header = request.headers.get("X-Tenant-ID")
    if tenant_slug_header or tenant_id_header:
        tenant = await resolve_tenant_from_request(request, db)
        if tenant and customer.tenant_id and customer.tenant_id != tenant.id:
            raise HTTPException(status_code=403, detail="Customer session does not belong to this restaurant")

    await customer_service.touch_session_activity(db, token)
    return CustomerResponse(
        customer_id=customer.id,
        session_token=customer.session_token,
        name=customer.name,
        table_id=customer.table_id,
        status=customer.status,
        expires_at=customer.expires_at,
    )


@router.get("/me/bill")
async def get_session_bill(
    request: Request,
    x_session_token: str | None = Header(None, alias="X-Session-Token"),
    session_token: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Get itemized running bill strictly for the current customer session (Audit Gap B4).
    Calculates subtotal, CGST (2.5%), SGST (2.5%), and total amount.
    """
    token = x_session_token or session_token
    if not token:
        raise HTTPException(status_code=401, detail="Session token required")

    customer = await customer_service.get_customer_by_session(db, token)
    if not customer:
        raise HTTPException(status_code=404, detail="Active customer session not found")

    tenant_slug_header = request.headers.get("X-Tenant-Slug")
    tenant_id_header = request.headers.get("X-Tenant-ID")
    if tenant_slug_header or tenant_id_header:
        tenant = await resolve_tenant_from_request(request, db)
        if tenant and customer.tenant_id and customer.tenant_id != tenant.id:
            raise HTTPException(status_code=403, detail="Customer session does not belong to this restaurant")

    await customer_service.touch_session_activity(db, token)

    # Fetch all active / unpaid orders belonging strictly to this customer at their current table
    conditions = [
        Order.customer_id == customer.id,
        Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"]),
    ]
    if customer.table_id:
        conditions.append(Order.table_id == customer.table_id)

    stmt = (
        select(Order)
        .options(selectinload(Order.items))
        .where(*conditions)
        .order_by(Order.created_at.asc())
    )
    res = await db.execute(stmt)
    orders = res.scalars().all()

    bill_items = []
    subtotal = Decimal("0.00")

    for ord_obj in orders:
        for itm in ord_obj.items:
            subtotal += itm.subtotal
            bill_items.append({
                "order_id": str(ord_obj.id),
                "item_id": str(itm.id),
                "dish_id": str(itm.dish_id),
                "quantity": itm.quantity,
                "unit_price": float(itm.unit_price),
                "subtotal": float(itm.subtotal),
                "special_notes": itm.special_notes,
            })

    cgst = (subtotal * Decimal("0.025")).quantize(Decimal("0.01"))
    sgst = (subtotal * Decimal("0.025")).quantize(Decimal("0.01"))
    total_amount = subtotal + cgst + sgst

    table_label = None
    if customer.table_id:
        tbl_res = await db.execute(select(Table.label).where(Table.id == customer.table_id))
        table_label = tbl_res.scalar_one_or_none()

    return {
        "customer_id": str(customer.id),
        "customer_name": customer.name,
        "session_token": customer.session_token,
        "session_status": customer.status,
        "table_id": customer.table_id,
        "table_label": table_label or f"Table #{customer.table_id or 'N/A'}",
        "order_count": len(orders),
        "items": bill_items,
        "subtotal": float(subtotal),
        "cgst": float(cgst),
        "sgst": float(sgst),
        "total_amount": float(total_amount),
        "currency": "INR",
    }


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    real_ip = request.headers.get("X-Real-IP")
    if real_ip:
        return real_ip.strip()
    if request.client and request.client.host:
        return request.client.host
    return "127.0.0.1"


# ---------------------------------------------------------------------------
# Table PIN Verification (Server-Signed Token Issuance)
# ---------------------------------------------------------------------------
@router.post("/table/verify-pin", response_model=TablePinVerifyResponse)
async def verify_table_pin_endpoint(
    body: TablePinVerifyRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """
    Validates physical 4-digit table PIN, checks per-IP rate limit (5 fails -> 15 min lock),
    and mints a server-signed PIN token embedding the table's pin_epoch.
    """
    tenant = await resolve_tenant_from_request(request, db)
    tenant_id = tenant.id if tenant else None
    client_ip = get_client_ip(request)

    # 1. Check per-IP rate limit (Zero DoS to legitimate table companions)
    await check_and_increment_pin_ip_rate_limit(redis, str(tenant_id or "default"), body.table_id, client_ip)

    # 2. Query Table
    tbl_res = await db.execute(select(Table).where(Table.id == body.table_id))
    table = tbl_res.scalar_one_or_none()
    if not table:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Table {body.table_id} not found")

    # 3. Constant-time comparison
    is_valid = verify_table_pin_constant_time(table, body.pin)
    if not is_valid:
        await record_failed_pin_attempt(redis, str(tenant_id or "default"), body.table_id, client_ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Incorrect PIN for Table {body.table_id}. Please check the table standee.",
        )

    # 4. Successful verification -> reset attempt counter
    await reset_pin_rate_limit(redis, str(tenant_id or "default"), body.table_id, client_ip)

    pin_epoch = int(table.pin_updated_at.timestamp()) if table.pin_updated_at else 0
    pin_token = generate_pin_token(
        tenant_id=tenant_id or table.tenant_id,
        table_id=body.table_id,
        session_token=body.session_token,
        pin_epoch=pin_epoch,
        ttl_seconds=28800,
    )

    return TablePinVerifyResponse(
        pin_token=pin_token,
        table_id=body.table_id,
        expires_in=28800,
        pin_epoch=pin_epoch,
    )


# ---------------------------------------------------------------------------
# OTP Send Endpoint
# ---------------------------------------------------------------------------
@router.post("/otp/send", response_model=SendOtpResponse)
async def send_customer_otp(
    body: SendOtpRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """
    Sends 6-digit OTP via WhatsApp/SMS with rate limits, E.164 normalization, and resend semantics.
    """
    tenant = await resolve_tenant_from_request(request, db)
    tenant_id = tenant.id if tenant else None
    client_ip = get_client_ip(request)

    # Normalize phone to E.164 standard
    e164_phone = normalize_phone_e164(body.phone)

    # Dispatch OTP via service
    res = await OtpService.send_otp(
        redis=redis,
        tenant_id=tenant_id or "default",
        e164_phone=e164_phone,
        session_token=body.session_token,
        client_ip=client_ip,
        channel=body.channel,
    )

    return SendOtpResponse(**res)


# ---------------------------------------------------------------------------
# OTP Verify & Customer Migration Endpoint
# ---------------------------------------------------------------------------
@router.post("/otp/verify", response_model=VerifyOtpResponse)
async def verify_customer_otp(
    body: VerifyOtpRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """
    Atomic Lua verification of OTP code, guest cart/order migration,
    DPDP Act consent recording, and active bill resumption.
    """
    tenant = await resolve_tenant_from_request(request, db)
    tenant_id = tenant.id if tenant else None

    # Normalize phone to E.164
    e164_phone = normalize_phone_e164(body.phone)

    is_valid, status_str, _ = await OtpService.verify_otp(
        redis=redis,
        tenant_id=tenant_id or "default",
        e164_phone=e164_phone,
        input_otp=body.otp,
    )

    if not is_valid:
        if status_str == "LOCKED":
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many invalid OTP attempts. This verification challenge has been locked for security.",
            )
        elif status_str == "EXPIRED":
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="Verification code has expired. Please tap 'Resend OTP' to receive a new code.",
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid verification code. Please check your messages and try again.",
            )

    # Atomically bind customer and migrate any unlinked guest orders
    customer, active_resumed, migrated_count = await customer_service.verify_and_migrate_customer(
        db=db,
        tenant_id=tenant_id,
        table_id=body.table_id,
        session_token=body.session_token,
        e164_phone=e164_phone,
        name=body.name,
        consent_save_contact=body.consent_save_contact,
    )
    await db.commit()

    return VerifyOtpResponse(
        customer_id=customer.id,
        session_token=customer.session_token,
        name=customer.name,
        phone=customer.phone or e164_phone,
        is_verified=customer.is_phone_verified,
        active_order_resumed=active_resumed,
        migrated_orders_count=migrated_count,
    )


# ---------------------------------------------------------------------------
# Anonymous Guest Order Recovery by Claim Code
# ---------------------------------------------------------------------------
@router.post("/recover-by-claim-code", response_model=ClaimCodeRecoveryResponse)
async def recover_by_claim_code_endpoint(
    body: ClaimCodeRecoveryRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Allows an anonymous guest whose browser session was lost to recover their
    active table order and bill using the human-readable claim code (e.g. TAB4-8921).
    """
    try:
        order, customer = await customer_service.recover_order_by_claim_code(
            db=db,
            table_id=body.table_id,
            claim_code=body.claim_code,
            session_token=body.session_token,
        )
        await db.commit()
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))

    return ClaimCodeRecoveryResponse(
        order_id=order.id,
        customer_id=customer.id,
        table_id=order.table_id,
        claim_code=order.claim_code,
        total_amount=order.total_amount,
        status=order.status,
    )

