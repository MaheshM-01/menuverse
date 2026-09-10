"""Admin Authentication — JWT login endpoint."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db
from app.core.security import create_access_token, verify_password
from app.db.models import Admin

router = APIRouter(prefix="/admin", tags=["Admin Auth"])


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    admin_name: str
    role: str
    tenant_id: str | None = None
    tenant_slug: str | None = None
    tenant_name: str | None = None


@router.post("/login", response_model=LoginResponse)
async def admin_login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    """Authenticate admin and return JWT token with tenant scope."""
    from sqlalchemy.orm import selectinload

    result = await db.execute(
        select(Admin)
        .options(selectinload(Admin.tenant))
        .where(Admin.username == body.username, Admin.is_active == True)
    )
    admin = result.scalar_one_or_none()

    if admin is None or not verify_password(body.password, admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    tenant_id_str = str(admin.tenant_id) if admin.tenant_id else None
    tenant_slug_str = admin.tenant.slug if admin.tenant else None
    tenant_name_str = admin.tenant.name if admin.tenant else None

    token = create_access_token(
        data={
            "sub": str(admin.id),
            "role": admin.role,
            "tenant_id": tenant_id_str,
            "tenant_slug": tenant_slug_str,
        }
    )

    return LoginResponse(
        access_token=token,
        admin_name=admin.full_name,
        role=admin.role,
        tenant_id=tenant_id_str,
        tenant_slug=tenant_slug_str,
        tenant_name=tenant_name_str,
    )


@router.get("/floor-plan")
async def get_floor_plan_admin_alias(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Direct alias for /api/v1/admin/tables/floor/status so /admin/floor-plan always succeeds."""
    from app.services import table_service
    tenant_id = getattr(admin, "tenant_id", None)
    return await table_service.get_floor_plan(db, tenant_id=tenant_id)

