"""
SQLAlchemy ORM Models — Multi-Tenant B2B SaaS Schema.

24 Tables | Fully synchronized with implementation_plan.md
"""

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


# ===========================================================================
# MULTI-TENANT CORE MODELS
# ===========================================================================


# ---------------------------------------------------------------------------
# T1. TENANTS — Each Restaurant/Hotel is a Tenant
# ---------------------------------------------------------------------------
class Tenant(Base):
    __tablename__ = "tenants"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    custom_domain: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    logo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    timezone: Mapped[str] = mapped_column(String(50), nullable=False, default="Asia/Kolkata")
    plan_tier: Mapped[str] = mapped_column(
        String(20), nullable=False, default="starter"
    )
    subscription_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="trialing"
    )
    merchant_upi_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    payment_mode: Mapped[str] = mapped_column(String(30), nullable=False, default="byog")
    gateway_provider: Mapped[str] = mapped_column(String(30), nullable=False, default="razorpay")
    gateway_key_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    gateway_key_secret_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    gateway_webhook_secret_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    bank_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    bank_account_number_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    bank_ifsc: Mapped[str | None] = mapped_column(String(20), nullable=True)
    bank_account_holder: Mapped[str | None] = mapped_column(String(200), nullable=True)
    settlement_cycle: Mapped[str] = mapped_column(String(30), nullable=False, default="realtime_upi")
    service_charge_pct: Mapped[Decimal] = mapped_column(
        Numeric(4, 2), nullable=False, default=Decimal("5.00")
    )
    # Discovery / Geolocation fields
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    avg_rating: Mapped[float | None] = mapped_column(Float, nullable=True, default=0.0)
    total_reviews: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cuisine_tags: Mapped[str | None] = mapped_column(String(300), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    subscription: Mapped["Subscription | None"] = relationship(
        back_populates="tenant", uselist=False, cascade="all, delete-orphan"
    )
    admins: Mapped[list["Admin"]] = relationship(back_populates="tenant")
    tables: Mapped[list["Table"]] = relationship(back_populates="tenant")
    categories: Mapped[list["Category"]] = relationship(back_populates="tenant")
    dishes: Mapped[list["Dish"]] = relationship(back_populates="tenant")
    customers: Mapped[list["Customer"]] = relationship(back_populates="tenant")
    orders: Mapped[list["Order"]] = relationship(back_populates="tenant")
    guest_invoices: Mapped[list["GuestInvoice"]] = relationship(back_populates="tenant")
    customer_crm_records: Mapped[list["CustomerCRM"]] = relationship(back_populates="tenant")
    ar_interaction_logs: Mapped[list["ARInteractionLog"]] = relationship(back_populates="tenant")
    audit_logs: Mapped[list["PlatformAuditLog"]] = relationship(back_populates="tenant")
    special_offers: Mapped[list["SpecialOffer"]] = relationship(back_populates="tenant")
    reservations: Mapped[list["TableReservation"]] = relationship(back_populates="tenant")

    __table_args__ = (
        CheckConstraint(
            "plan_tier IN ('starter', 'professional', 'enterprise')",
            name="ck_tenants_plan_tier",
        ),
        CheckConstraint(
            "subscription_status IN ('trialing', 'active', 'past_due', 'cancelled', 'suspended')",
            name="ck_tenants_sub_status",
        ),
        Index("idx_tenants_slug", "slug"),
        Index("idx_tenants_status", "subscription_status"),
    )


# ---------------------------------------------------------------------------
# T2. SUBSCRIPTION_PLANS — Pricing Tiers
# ---------------------------------------------------------------------------
class SubscriptionPlan(Base):
    __tablename__ = "subscription_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    tier: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    price_monthly_usd: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False)
    stripe_price_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    max_dishes: Mapped[int] = mapped_column(Integer, nullable=False, default=999999)  # Unlimited for ALL subscription tiers!
    max_tables: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    monthly_ai_credits: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    has_analytics: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    has_crm: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    has_custom_domain: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    has_white_label: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    free_trial_days: Mapped[int] = mapped_column(Integer, nullable=False, default=14)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    __table_args__ = (
        CheckConstraint(
            "tier IN ('starter', 'professional', 'enterprise')",
            name="ck_plans_tier",
        ),
    )


# ---------------------------------------------------------------------------
# T3. SUBSCRIPTIONS — Active Stripe Subscription per Tenant
# ---------------------------------------------------------------------------
class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    stripe_customer_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    stripe_subscription_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    plan_tier: Mapped[str] = mapped_column(String(20), nullable=False, default="starter")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="trialing")
    monthly_ai_credits_total: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    monthly_ai_credits_remaining: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    current_period_start: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    current_period_end: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    trial_end: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="subscription")

    __table_args__ = (
        CheckConstraint(
            "status IN ('trialing', 'active', 'past_due', 'cancelled', 'suspended')",
            name="ck_subscriptions_status",
        ),
        Index("idx_subscriptions_tenant", "tenant_id"),
    )


# ---------------------------------------------------------------------------
# T4. SUPER_ADMINS — CEO / Platform Administrators
# ---------------------------------------------------------------------------
class SuperAdmin(Base):
    __tablename__ = "super_admins"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    email: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(100), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


# ===========================================================================
# EXISTING MODELS — NOW WITH tenant_id FK
# ===========================================================================


# ---------------------------------------------------------------------------
# 1. ADMINS — Restaurant Staff Authentication
# ---------------------------------------------------------------------------
class Admin(Base):
    __tablename__ = "admins"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    username: Mapped[str] = mapped_column(String(50), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(100), nullable=False)
    role: Mapped[str] = mapped_column(
        String(20), nullable=False, default="manager"
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="admins")
    dishes: Mapped[list["Dish"]] = relationship(back_populates="created_by_admin")
    categories: Mapped[list["Category"]] = relationship(back_populates="created_by_admin")

    __table_args__ = (
        CheckConstraint("role IN ('owner', 'manager', 'chef', 'staff')", name="ck_admins_role"),
        UniqueConstraint("tenant_id", "username", name="uq_admins_tenant_username"),
        Index("idx_admins_tenant", "tenant_id"),
    )


# ---------------------------------------------------------------------------
# 2. TABLES — Physical Restaurant Tables with Status Lifecycle
# ---------------------------------------------------------------------------
class Table(Base):
    __tablename__ = "tables"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    label: Mapped[str] = mapped_column(String(20), nullable=False, default="Table")
    table_name: Mapped[str | None] = mapped_column(String(100), nullable=True, default=None)
    capacity: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    is_occupied: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="EMPTY"
    )
    current_customer_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    occupied_since: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    locked_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    locked_by_session: Mapped[str | None] = mapped_column(
        String(100), nullable=True
    )
    cleaning_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    qr_token: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), default=uuid.uuid4
    )
    qr_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    current_pin: Mapped[str] = mapped_column(String(4), nullable=False, default="1234")
    pin_updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="tables")
    qr_code: Mapped["QRCode | None"] = relationship(back_populates="table", uselist=False)
    customers: Mapped[list["Customer"]] = relationship(back_populates="table")
    orders: Mapped[list["Order"]] = relationship(back_populates="table")
    reviews: Mapped[list["Review"]] = relationship(back_populates="table")

    __table_args__ = (
        CheckConstraint("capacity > 0", name="ck_tables_capacity"),
        CheckConstraint(
            "status IN ('EMPTY', 'LOCKED', 'OCCUPIED_BROWSING', 'FOOD_COOKING', "
            "'FOOD_SERVED', 'AWAITING_PAYMENT', 'CASH_VERIFICATION', 'PAID', 'CLEANING')",
            name="ck_tables_status",
        ),
        Index("idx_tables_tenant", "tenant_id"),
        Index("idx_tables_status", "status"),
    )


# ---------------------------------------------------------------------------
# 3. QR_CODES — Unique QR Per Table
# ---------------------------------------------------------------------------
class QRCode(Base):
    __tablename__ = "qr_codes"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    table_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("tables.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    qr_data: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    table: Mapped["Table"] = relationship(back_populates="qr_code")


# ---------------------------------------------------------------------------
# 4. CUSTOMERS — Mandatory Name Onboarding per Session
# ---------------------------------------------------------------------------
class Customer(Base):
    __tablename__ = "customers"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=True
    )
    session_token: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    email: Mapped[str | None] = mapped_column(String(100), nullable=True)
    table_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("tables.id"), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="ACTIVE"
    )
    device_token: Mapped[str | None] = mapped_column(String(255), nullable=True)
    party_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )  # v1.1 Shared Party Billing milestone
    is_phone_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    qr_mode: Mapped[str] = mapped_column(String(20), nullable=False, default="DINE")
    consent_saved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    last_activity_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="customers")
    table: Mapped["Table"] = relationship(back_populates="customers")
    orders: Mapped[list["Order"]] = relationship(back_populates="customer")
    payments: Mapped[list["Payment"]] = relationship(back_populates="customer")
    reviews: Mapped[list["Review"]] = relationship(back_populates="customer")
    crm_record: Mapped["CustomerCRM | None"] = relationship(back_populates="customer", uselist=False)

    __table_args__ = (
        Index("idx_customers_tenant", "tenant_id"),
        Index("idx_customers_session", "session_token"),
        Index("idx_customers_table", "table_id"),
        Index("idx_customers_table_status", "table_id", "status"),
        Index("idx_customers_device", "device_token"),
        UniqueConstraint("tenant_id", "phone", name="uq_customers_tenant_phone"),
    )


# ---------------------------------------------------------------------------
# 5. CATEGORIES — Menu Category Groups
# ---------------------------------------------------------------------------
class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="categories")
    created_by_admin: Mapped["Admin | None"] = relationship(back_populates="categories")
    dishes: Mapped[list["Dish"]] = relationship(back_populates="category")

    __table_args__ = (
        UniqueConstraint("tenant_id", "name", name="uq_categories_tenant_name"),
        Index("idx_categories_tenant", "tenant_id"),
    )


# ---------------------------------------------------------------------------
# 6. DISHES — Full Menu Items with Pricing and Prep Time
# ---------------------------------------------------------------------------
class Dish(Base):
    __tablename__ = "dishes"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    category_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("categories.id"), nullable=False
    )
    base_prep_time_min: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    ingredients_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    auto_86_threshold: Mapped[int | None] = mapped_column(Integer, nullable=True)
    last_86_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_86_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_veg: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_alcohol: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    hsn_code: Mapped[str | None] = mapped_column(String(20), nullable=True, default="2106")
    spice_level: Mapped[int | None] = mapped_column(Integer, nullable=True, default=0)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    estimated_cost: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="dishes")
    created_by_admin: Mapped["Admin | None"] = relationship(back_populates="dishes")
    category: Mapped["Category"] = relationship(back_populates="dishes")
    assets: Mapped[list["DishAsset"]] = relationship(back_populates="dish", cascade="all, delete-orphan")
    nutrition: Mapped["DishNutrition | None"] = relationship(back_populates="dish", uselist=False, cascade="all, delete-orphan")
    dietary_tags: Mapped[list["DishDietaryTag"]] = relationship(back_populates="dish", cascade="all, delete-orphan")
    order_items: Mapped[list["OrderItem"]] = relationship(back_populates="dish")
    ar_interaction_logs: Mapped[list["ARInteractionLog"]] = relationship(back_populates="dish")

    __table_args__ = (
        CheckConstraint("price > 0", name="ck_dishes_price"),
        CheckConstraint("base_prep_time_min > 0", name="ck_dishes_prep_time"),
        CheckConstraint("spice_level BETWEEN 0 AND 5", name="ck_dishes_spice"),
        Index("idx_dishes_tenant", "tenant_id"),
        Index("idx_dishes_category", "category_id"),
        Index("idx_dishes_available", "is_available"),
    )


# ---------------------------------------------------------------------------
# 7. DISH_ASSETS — Photos (.jpg) and 3D AR Models (.glb)
# ---------------------------------------------------------------------------
class DishAsset(Base):
    __tablename__ = "dish_assets"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    dish_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("dishes.id", ondelete="CASCADE"), nullable=False
    )
    asset_type: Mapped[str] = mapped_column(String(10), nullable=False)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_size_kb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    dish: Mapped["Dish"] = relationship(back_populates="assets")

    __table_args__ = (
        CheckConstraint("asset_type IN ('jpg', 'png', 'glb', 'usdz')", name="ck_assets_type"),
        Index("idx_dish_assets_dish", "dish_id"),
    )


# ---------------------------------------------------------------------------
# 8. DISH_NUTRITION — Auto-Calculated Macros
# ---------------------------------------------------------------------------
class DishNutrition(Base):
    __tablename__ = "dish_nutrition"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    dish_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("dishes.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    protein_g: Mapped[Decimal] = mapped_column(Numeric(6, 1), nullable=False, default=0)
    carbs_g: Mapped[Decimal] = mapped_column(Numeric(6, 1), nullable=False, default=0)
    fat_g: Mapped[Decimal] = mapped_column(Numeric(6, 1), nullable=False, default=0)
    calories: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fiber_g: Mapped[Decimal | None] = mapped_column(Numeric(6, 1), nullable=True, default=0)
    calculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    dish: Mapped["Dish"] = relationship(back_populates="nutrition")


# ---------------------------------------------------------------------------
# 9. DIETARY_TAGS & DISH_DIETARY_TAGS — Many-to-Many
# ---------------------------------------------------------------------------
class DietaryTag(Base):
    __tablename__ = "dietary_tags"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)

    # Relationships
    dish_tags: Mapped[list["DishDietaryTag"]] = relationship(back_populates="tag")


class DishDietaryTag(Base):
    __tablename__ = "dish_dietary_tags"

    dish_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("dishes.id", ondelete="CASCADE"), primary_key=True
    )
    tag_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("dietary_tags.id", ondelete="CASCADE"), primary_key=True
    )

    # Relationships
    dish: Mapped["Dish"] = relationship(back_populates="dietary_tags")
    tag: Mapped["DietaryTag"] = relationship(back_populates="dish_tags")


# ---------------------------------------------------------------------------
# 10. ORDERS — Running Bill per Customer Session
# ---------------------------------------------------------------------------
class Order(Base):
    __tablename__ = "orders"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id"), nullable=False
    )
    table_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("tables.id"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="CONFIRMED"
    )
    batch_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    total_amount: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00")
    )
    ai_predicted_eta_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    cooking_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    ready_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    served_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    actual_prep_time_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="waiter")
    aggregator_order_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    table_session_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    claim_code: Mapped[str | None] = mapped_column(String(16), nullable=True, index=True)
    approval_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="APPROVED"
    )
    approved_by_staff_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    reject_reason: Mapped[str | None] = mapped_column(String(100), nullable=True)
    is_remote_flagged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    qr_mode: Mapped[str] = mapped_column(String(20), nullable=False, default="DINE")
    destination: Mapped[str] = mapped_column(String(50), nullable=False, default="")
    sub_table_tab: Mapped[str | None] = mapped_column(String(10), nullable=True, index=True)
    token_number: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    customer_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    customer_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="orders")
    customer: Mapped["Customer"] = relationship(back_populates="orders")
    table: Mapped["Table"] = relationship(back_populates="orders")
    items: Mapped[list["OrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")
    status_logs: Mapped[list["OrderStatusLog"]] = relationship(back_populates="order", cascade="all, delete-orphan")
    payments: Mapped[list["Payment"]] = relationship(back_populates="order")
    reviews: Mapped[list["Review"]] = relationship(back_populates="order")
    guest_invoice: Mapped["GuestInvoice | None"] = relationship(back_populates="order", uselist=False)

    __table_args__ = (
        CheckConstraint(
            "status IN ('CONFIRMED', 'COOKING', 'READY', 'SERVED', 'PAID', 'CANCELLED')",
            name="ck_orders_status",
        ),
        Index("idx_orders_tenant", "tenant_id"),
        Index("idx_orders_customer", "customer_id"),
        Index("idx_orders_customer_status", "customer_id", "status"),
        Index("idx_orders_table", "table_id"),
        Index("idx_orders_status", "status"),
        Index("idx_orders_date", "created_at"),
    )


# ---------------------------------------------------------------------------
# 11. ORDER_ITEMS — Individual Dishes within an Order
# ---------------------------------------------------------------------------
class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False
    )
    dish_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("dishes.id"), nullable=False
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    subtotal: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    special_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    order: Mapped["Order"] = relationship(back_populates="items")
    dish: Mapped["Dish"] = relationship()
    dish: Mapped["Dish"] = relationship(back_populates="order_items")

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_order_items_qty"),
        Index("idx_order_items_order", "order_id"),
        Index("idx_order_items_dish", "dish_id"),
    )


# ---------------------------------------------------------------------------
# 12. ORDER_STATUS_LOG — Audit Trail for Kitchen Tracking
# ---------------------------------------------------------------------------
class OrderStatusLog(Base):
    __tablename__ = "order_status_log"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False
    )
    old_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    new_status: Mapped[str] = mapped_column(String(20), nullable=False)
    changed_by: Mapped[str | None] = mapped_column(String(50), nullable=True)
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    order: Mapped["Order"] = relationship(back_populates="status_logs")

    __table_args__ = (
        Index("idx_status_log_order", "order_id"),
    )


# ---------------------------------------------------------------------------
# 13. PAYMENTS — Gateway-Agnostic Payment System (V3)
# ---------------------------------------------------------------------------
class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id"), nullable=False
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id"), nullable=False
    )
    invoice_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("guest_invoices.id"), nullable=True
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    payment_method: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="CREATED"
    )

    # Gateway-agnostic fields (works with ANY payment provider)
    gateway_provider: Mapped[str] = mapped_column(
        String(50), nullable=False, default="manual"
    )
    gateway_order_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    gateway_txn_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    gateway_refund_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    gateway_raw_response: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    # Staff verification (for cash/POS/manual UPI)
    verified_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # Retry tracking
    retry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_retries: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Refund tracking
    refund_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    refund_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    refunded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # Staff-entered reference (for POS swipe / manual UPI)
    staff_txn_reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    order: Mapped["Order"] = relationship(back_populates="payments")
    customer: Mapped["Customer"] = relationship(back_populates="payments")

    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_payments_amount"),
        CheckConstraint(
            "payment_method IN ('CASH', 'UPI', 'CARD', 'POS_SWIPE', 'BANK_TRANSFER', 'WALLET', 'SPLIT')",
            name="ck_payments_method",
        ),
        CheckConstraint(
            "status IN ('CREATED', 'PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', "
            "'RETRY', 'ABANDONED', 'REFUND_REQUESTED', 'REFUNDED', 'REFUND_DENIED', 'SETTLED')",
            name="ck_payments_status",
        ),
        Index("idx_payments_tenant", "tenant_id"),
        Index("idx_payments_order", "order_id"),
        Index("idx_payments_status", "status"),
        Index("idx_payments_method", "payment_method"),
        Index("idx_payments_date", "created_at"),
        Index("idx_payments_gateway", "gateway_provider"),
        Index("idx_payments_tenant_status", "tenant_id", "status"),
        Index("idx_payments_tenant_date", "tenant_id", "created_at"),
    )


# ---------------------------------------------------------------------------
# INVOICE COUNTERS — Thread-Safe Sequential Invoice Numbering
# ---------------------------------------------------------------------------
class InvoiceCounter(Base):
    __tablename__ = "invoice_counters"

    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), primary_key=True
    )
    last_number: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


# ---------------------------------------------------------------------------
# PAYMENT AUDIT LOGS — Immutable Audit Trail for Financial Compliance
# ---------------------------------------------------------------------------
class PaymentAuditLog(Base):
    __tablename__ = "payment_audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    payment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("payments.id", ondelete="CASCADE"), nullable=False
    )
    old_status: Mapped[str] = mapped_column(String(30), nullable=False)
    new_status: Mapped[str] = mapped_column(String(30), nullable=False)
    changed_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(45), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        Index("idx_audit_payment", "payment_id"),
        Index("idx_audit_tenant_date", "tenant_id", "created_at"),
    )


# ---------------------------------------------------------------------------
# LEDGER ENTRIES — Double-Entry General Ledger
# ---------------------------------------------------------------------------
class LedgerEntry(Base):
    __tablename__ = "ledger_entries"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    payment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("payments.id"), nullable=True
    )
    debit_account: Mapped[str] = mapped_column(String(50), nullable=False)
    credit_account: Mapped[str] = mapped_column(String(50), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    narration: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        Index("idx_ledger_tenant_date", "tenant_id", "created_at"),
        Index("idx_ledger_payment", "payment_id"),
    )


# ---------------------------------------------------------------------------
# CASH SHIFTS — Staff Cash Float Open/Close & Reconciliation
# ---------------------------------------------------------------------------
class CashShift(Base):
    __tablename__ = "cash_shifts"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    staff_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=False
    )
    opening_float: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    expected_closing: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    actual_closing: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    variance: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="OPEN")  # OPEN, CLOSED, DISCREPANCY
    opened_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    closed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    __table_args__ = (
        CheckConstraint("status IN ('OPEN', 'CLOSED', 'DISCREPANCY')", name="ck_cash_shift_status"),
        Index("idx_cash_shifts_tenant_staff", "tenant_id", "staff_id"),
        Index("idx_cash_shifts_status", "status"),
    )


# ---------------------------------------------------------------------------
# 14. REVIEWS — Post-Payment Customer Feedback
# ---------------------------------------------------------------------------
class Review(Base):
    __tablename__ = "reviews"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id"), nullable=False
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id"), nullable=False
    )
    table_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("tables.id"), nullable=False
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    order: Mapped["Order"] = relationship(back_populates="reviews")
    customer: Mapped["Customer"] = relationship(back_populates="reviews")
    table: Mapped["Table"] = relationship(back_populates="reviews")

    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name="ck_reviews_rating"),
        Index("idx_reviews_order", "order_id"),
        Index("idx_reviews_date", "created_at"),
    )


# ===========================================================================
# BILLING, CRM & ANALYTICS MODELS
# ===========================================================================


# ---------------------------------------------------------------------------
# B1. GUEST_INVOICES — POS Tax Invoice per Order
# ---------------------------------------------------------------------------
class GuestInvoice(Base):
    __tablename__ = "guest_invoices"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id"), nullable=False, unique=True
    )
    invoice_number: Mapped[str] = mapped_column(String(50), nullable=False)
    subtotal: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    food_cgst: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    food_sgst: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    alcohol_tax: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    service_charge: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    total_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    payment_method: Mapped[str | None] = mapped_column(String(20), nullable=True)
    upi_txn_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    paid_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="guest_invoices")
    order: Mapped["Order"] = relationship(back_populates="guest_invoice")
    bill_splits: Mapped[list["BillSplit"]] = relationship(back_populates="invoice", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING', 'PAID', 'PARTIALLY_PAID', 'CANCELLED')",
            name="ck_invoices_status",
        ),
        Index("idx_invoices_tenant", "tenant_id"),
        Index("idx_invoices_date", "created_at"),
    )


# ---------------------------------------------------------------------------
# B2. BILL_SPLITS — Split Payments for a Guest Invoice
# ---------------------------------------------------------------------------
class BillSplit(Base):
    __tablename__ = "bill_splits"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    invoice_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("guest_invoices.id", ondelete="CASCADE"), nullable=False
    )
    split_type: Mapped[str] = mapped_column(String(20), nullable=False)
    payer_name: Mapped[str] = mapped_column(String(100), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    payment_method: Mapped[str | None] = mapped_column(String(20), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    paid_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # Relationships
    invoice: Mapped["GuestInvoice"] = relationship(back_populates="bill_splits")

    __table_args__ = (
        CheckConstraint(
            "split_type IN ('EQUAL', 'BY_ITEM', 'CUSTOM')",
            name="ck_splits_type",
        ),
        CheckConstraint("amount > 0", name="ck_splits_amount"),
        Index("idx_splits_invoice", "invoice_id"),
    )


# ---------------------------------------------------------------------------
# C1. CUSTOMER_CRM — Lifetime Value & Guest Intelligence
# ---------------------------------------------------------------------------
class CustomerCRM(Base):
    __tablename__ = "customer_crm"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id", ondelete="CASCADE"), nullable=False
    )
    total_visits: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    total_spend: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    avg_bill_value: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    favorite_category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    favorite_dish_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    dietary_preference: Mapped[str | None] = mapped_column(String(20), nullable=True)
    vip_status: Mapped[str] = mapped_column(String(20), nullable=False, default="NEW")
    last_visit_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="customer_crm_records")
    customer: Mapped["Customer"] = relationship(back_populates="crm_record")

    __table_args__ = (
        UniqueConstraint("tenant_id", "customer_id", name="uq_crm_tenant_customer"),
        CheckConstraint(
            "vip_status IN ('NEW', 'REGULAR', 'VIP', 'CHAMPION')",
            name="ck_crm_vip_status",
        ),
        Index("idx_crm_tenant", "tenant_id"),
        Index("idx_crm_vip", "vip_status"),
    )


# ---------------------------------------------------------------------------
# A1. AR_INTERACTION_LOGS — 3D View-to-Order Tracking
# ---------------------------------------------------------------------------
class ARInteractionLog(Base):
    __tablename__ = "ar_interaction_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    dish_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("dishes.id", ondelete="CASCADE"), nullable=False
    )
    customer_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id"), nullable=True
    )
    view_duration_sec: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    interaction_type: Mapped[str] = mapped_column(
        String(20), nullable=False, default="3D_VIEW"
    )
    led_to_order: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="ar_interaction_logs")
    dish: Mapped["Dish"] = relationship(back_populates="ar_interaction_logs")

    __table_args__ = (
        CheckConstraint(
            "interaction_type IN ('3D_VIEW', 'AR_VIEW', 'ROTATE', 'ZOOM')",
            name="ck_ar_interaction_type",
        ),
        Index("idx_ar_logs_tenant", "tenant_id"),
        Index("idx_ar_logs_dish", "dish_id"),
        Index("idx_ar_logs_date", "created_at"),
    )


# ---------------------------------------------------------------------------
# P1. PLATFORM_AUDIT_LOGS — CEO Platform Activity Audit Trail
# ---------------------------------------------------------------------------
class PlatformAuditLog(Base):
    __tablename__ = "platform_audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="SET NULL"), nullable=True
    )
    action: Mapped[str] = mapped_column(String(100), nullable=False)
    details: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    performed_by: Mapped[str | None] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant | None"] = relationship(back_populates="audit_logs")

    __table_args__ = (
        Index("idx_audit_action", "action"),
        Index("idx_audit_date", "created_at"),
    )


# ---------------------------------------------------------------------------
# S1. SPECIAL_OFFERS — Targeted VIP & Customer Exclusive Discounts
# ---------------------------------------------------------------------------
class SpecialOffer(Base):
    __tablename__ = "special_offers"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(150), nullable=False)
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)
    discount_type: Mapped[str] = mapped_column(String(20), nullable=False, default="PERCENTAGE")  # PERCENTAGE or FIXED_AMOUNT
    discount_value: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    min_order_value: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))

    # Target Scope: TIER (CHAMPION/VIP/REGULAR) or INDIVIDUAL (specific phone/customer_id)
    target_type: Mapped[str] = mapped_column(String(30), nullable=False, default="TIER")
    target_vip_tier: Mapped[str | None] = mapped_column(String(20), nullable=True)  # CHAMPION, VIP, REGULAR, ALL
    target_customer_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id", ondelete="CASCADE"), nullable=True
    )
    target_customer_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)

    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    valid_from: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    valid_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="special_offers")

    __table_args__ = (
        CheckConstraint("discount_type IN ('PERCENTAGE', 'FIXED_AMOUNT')", name="ck_offers_type"),
        CheckConstraint("target_type IN ('TIER', 'INDIVIDUAL')", name="ck_offers_target_type"),
        Index("idx_offers_tenant", "tenant_id"),
        Index("idx_offers_tier", "target_vip_tier"),
        Index("idx_offers_phone", "target_customer_phone"),
    )


# ---------------------------------------------------------------------------
# R1. TABLE_RESERVATIONS — Pre-Booking Mode
# ---------------------------------------------------------------------------
class TableReservation(Base):
    __tablename__ = "table_reservations"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    customer_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id", ondelete="SET NULL"), nullable=True
    )
    customer_name: Mapped[str] = mapped_column(String(100), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(20), nullable=False)
    table_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("tables.id"), nullable=True
    )
    reservation_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    party_size: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="CONFIRMED")  # CONFIRMED, SEATED, CANCELLED
    pre_order_json: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship(back_populates="reservations")

    __table_args__ = (
        CheckConstraint("status IN ('CONFIRMED', 'SEATED', 'CANCELLED')", name="ck_res_status"),
        Index("idx_res_tenant", "tenant_id"),
        Index("idx_res_date", "reservation_date"),
        Index("idx_res_phone", "customer_phone"),
    )


# ---------------------------------------------------------------------------
# PHASE 3: MENU_AUDIT_LOG — Audit Trail for Menu Changes
# ---------------------------------------------------------------------------
class MenuAuditLog(Base):
    __tablename__ = "menu_audit_log"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    entity_type: Mapped[str] = mapped_column(
        String(20), nullable=False
    )  # "dish" | "category"
    entity_id: Mapped[str] = mapped_column(String(50), nullable=False)
    action: Mapped[str] = mapped_column(
        String(10), nullable=False
    )  # "CREATE" | "UPDATE" | "DELETE"
    before_snapshot: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    after_snapshot: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    changed_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        CheckConstraint(
            "action IN ('CREATE', 'UPDATE', 'DELETE')",
            name="ck_audit_action",
        ),
        CheckConstraint(
            "entity_type IN ('dish', 'category')",
            name="ck_audit_entity_type",
        ),
        Index("idx_audit_tenant", "tenant_id"),
        Index("idx_audit_entity", "entity_type", "entity_id"),
        Index("idx_audit_created", "created_at"),
    )


# ===========================================================================
# V3 NEW MODELS — Inventory, Staff, Settlement, NLP
# ===========================================================================


# ---------------------------------------------------------------------------
# N1. DAILY_SETTLEMENT — Day-End Settlement Report
# ---------------------------------------------------------------------------
class DailySettlement(Base):
    __tablename__ = "daily_settlements"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    settlement_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    total_orders: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    gross_revenue: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    net_revenue: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    total_tax: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    total_discounts: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    cash_collected: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    upi_collected: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    card_collected: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    pos_swipe_collected: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    other_collected: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    refunds_total: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    settlement_data: Mapped[dict | None] = mapped_column(JSONB, nullable=True)  # Detailed breakdown
    settled_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING', 'SETTLED', 'DISCREPANCY')",
            name="ck_settlement_status",
        ),
        UniqueConstraint("tenant_id", "settlement_date", name="uq_settlement_date"),
        Index("idx_settlement_tenant", "tenant_id"),
        Index("idx_settlement_date", "settlement_date"),
    )


# ---------------------------------------------------------------------------
# N2. INGREDIENTS — Raw Materials Inventory
# ---------------------------------------------------------------------------
class Ingredient(Base):
    __tablename__ = "ingredients"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(50), nullable=False, default="general")
    unit: Mapped[str] = mapped_column(String(20), nullable=False, default="kg")
    cost_per_unit: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    current_stock: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False, default=Decimal("0.000"))
    reorder_level: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False, default=Decimal("0.000"))
    max_stock: Mapped[Decimal | None] = mapped_column(Numeric(10, 3), nullable=True)
    shelf_life_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_perishable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    recipe_usages: Mapped[list["RecipeIngredient"]] = relationship(back_populates="ingredient")
    stock_transactions: Mapped[list["StockTransaction"]] = relationship(back_populates="ingredient")
    wastage_logs: Mapped[list["WastageLog"]] = relationship(back_populates="ingredient")

    __table_args__ = (
        CheckConstraint("cost_per_unit >= 0", name="ck_ingredients_cost"),
        CheckConstraint("current_stock >= 0", name="ck_ingredients_stock"),
        UniqueConstraint("tenant_id", "name", name="uq_ingredients_tenant_name"),
        Index("idx_ingredients_tenant", "tenant_id"),
        Index("idx_ingredients_stock", "current_stock"),
    )


# ---------------------------------------------------------------------------
# N3. RECIPE_INGREDIENTS — Dish-to-Ingredient Mapping
# ---------------------------------------------------------------------------
class RecipeIngredient(Base):
    __tablename__ = "recipe_ingredients"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    dish_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("dishes.id", ondelete="CASCADE"), nullable=False
    )
    ingredient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False
    )
    quantity_per_serving: Mapped[Decimal] = mapped_column(
        Numeric(10, 3), nullable=False
    )
    unit: Mapped[str] = mapped_column(String(20), nullable=False, default="g")
    yield_percentage: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("100.00")
    )

    # Relationships
    dish: Mapped["Dish"] = relationship()
    ingredient: Mapped["Ingredient"] = relationship(back_populates="recipe_usages")

    __table_args__ = (
        CheckConstraint("quantity_per_serving > 0", name="ck_recipe_qty"),
        CheckConstraint("yield_percentage > 0 AND yield_percentage <= 100", name="ck_recipe_yield_pct"),
        UniqueConstraint("dish_id", "ingredient_id", name="uq_recipe_dish_ingredient"),
        Index("idx_recipe_dish", "dish_id"),
        Index("idx_recipe_ingredient", "ingredient_id"),
    )


# ---------------------------------------------------------------------------
# N3.1 SUB_RECIPES - Multi-Level / Nested BOM Base Recipes
# ---------------------------------------------------------------------------
class SubRecipe(Base):
    __tablename__ = "sub_recipes"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    yield_quantity: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    yield_unit: Mapped[str] = mapped_column(String(20), nullable=False, default="g")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    ingredients: Mapped[list["SubRecipeIngredient"]] = relationship(
        back_populates="sub_recipe", cascade="all, delete-orphan"
    )

    __table_args__ = (
        CheckConstraint("yield_quantity > 0", name="ck_sub_recipe_yield_qty"),
        Index("idx_sub_recipe_tenant", "tenant_id"),
    )


class SubRecipeIngredient(Base):
    __tablename__ = "sub_recipe_ingredients"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    sub_recipe_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sub_recipes.id", ondelete="CASCADE"), nullable=False
    )
    ingredient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False
    )
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    unit: Mapped[str] = mapped_column(String(20), nullable=False, default="g")
    yield_percentage: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("100.00")
    )

    sub_recipe: Mapped["SubRecipe"] = relationship(back_populates="ingredients")
    ingredient: Mapped["Ingredient"] = relationship()

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_sub_recipe_ing_qty"),
        CheckConstraint("yield_percentage > 0 AND yield_percentage <= 100", name="ck_sub_recipe_yield_pct"),
        UniqueConstraint("sub_recipe_id", "ingredient_id", name="uq_sub_recipe_ingredient"),
        Index("idx_sub_recipe_ing_sub", "sub_recipe_id"),
        Index("idx_sub_recipe_ing_ing", "ingredient_id"),
    )


class RecipeSubRecipeLink(Base):
    __tablename__ = "recipe_sub_recipe_links"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    dish_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("dishes.id", ondelete="CASCADE"), nullable=False
    )
    sub_recipe_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sub_recipes.id", ondelete="CASCADE"), nullable=False
    )
    quantity_per_serving: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    unit: Mapped[str] = mapped_column(String(20), nullable=False, default="g")

    dish: Mapped["Dish"] = relationship()
    sub_recipe: Mapped["SubRecipe"] = relationship()

    __table_args__ = (
        CheckConstraint("quantity_per_serving > 0", name="ck_recipe_sub_recipe_qty"),
        UniqueConstraint("dish_id", "sub_recipe_id", name="uq_recipe_sub_recipe"),
        Index("idx_recipe_sub_dish", "dish_id"),
        Index("idx_recipe_sub_sub", "sub_recipe_id"),
    )


# ---------------------------------------------------------------------------
# N3.2 UNIT_CONVERSIONS - Multi-Unit Scaling & Conversions
# ---------------------------------------------------------------------------
class UnitConversion(Base):
    __tablename__ = "unit_conversions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tenant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=True
    )
    from_unit: Mapped[str] = mapped_column(String(20), nullable=False)
    to_unit: Mapped[str] = mapped_column(String(20), nullable=False)
    factor: Mapped[Decimal] = mapped_column(Numeric(15, 6), nullable=False)

    __table_args__ = (
        CheckConstraint("factor > 0", name="ck_unit_conv_factor"),
        UniqueConstraint("tenant_id", "from_unit", "to_unit", name="uq_tenant_unit_conv"),
        Index("idx_unit_conv_lookup", "tenant_id", "from_unit", "to_unit"),
    )


# ---------------------------------------------------------------------------
# N3.3 RECIPE_VERSIONS - Historical Recipe Snapshots for Cost Auditing
# ---------------------------------------------------------------------------
class RecipeVersion(Base):
    __tablename__ = "recipe_versions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    dish_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("dishes.id", ondelete="CASCADE"), nullable=False
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    ingredients_snapshot: Mapped[dict] = mapped_column(JSONB, nullable=False)
    food_cost_at_snapshot: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )

    dish: Mapped["Dish"] = relationship()

    __table_args__ = (
        UniqueConstraint("dish_id", "version_number", name="uq_dish_recipe_version"),
        Index("idx_recipe_version_dish", "dish_id"),
    )


# ---------------------------------------------------------------------------
# P1. PRINT_JOBS & TENANT_PRINTERS - Hardware ESC/POS Print Gateway
# ---------------------------------------------------------------------------
class PrintJob(Base):
    __tablename__ = "print_jobs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    idempotency_key: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), unique=True, nullable=False, default=uuid.uuid4
    )
    job_type: Mapped[str] = mapped_column(String(20), nullable=False)
    template_name: Mapped[str] = mapped_column(String(50), nullable=False, default="KOT")
    printer_alias: Mapped[str] = mapped_column(String(50), nullable=False)
    payload_b64: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="QUEUED")
    retry_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_code: Mapped[str | None] = mapped_column(String(30), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    printed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    __table_args__ = (
        Index("idx_print_jobs_tenant_status", "tenant_id", "status"),
        Index("idx_print_jobs_idempotency", "idempotency_key"),
    )


class TenantPrinter(Base):
    __tablename__ = "tenant_printers"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    alias: Mapped[str] = mapped_column(String(50), nullable=False)
    printer_ip: Mapped[str] = mapped_column(String(50), nullable=False)
    printer_port: Mapped[int] = mapped_column(Integer, default=9100, nullable=False)
    printer_model: Mapped[str | None] = mapped_column(String(100), nullable=True)
    printer_brand: Mapped[str] = mapped_column(String(30), default="epson", nullable=False)
    job_types: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_status: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    last_status_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        UniqueConstraint("tenant_id", "alias", name="uq_tenant_printer_alias"),
        Index("idx_tenant_printers_tenant", "tenant_id"),
    )


# ---------------------------------------------------------------------------
# N4. STOCK_TRANSACTIONS — All Stock Movements (IN/OUT/WASTE/ADJUST)
# ---------------------------------------------------------------------------
class StockTransaction(Base):
    __tablename__ = "stock_transactions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    ingredient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False
    )
    transaction_type: Mapped[str] = mapped_column(String(20), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    total_cost: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    reference_type: Mapped[str | None] = mapped_column(String(50), nullable=True)  # "order", "purchase", "manual"
    reference_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    ingredient: Mapped["Ingredient"] = relationship(back_populates="stock_transactions")

    __table_args__ = (
        CheckConstraint(
            "transaction_type IN ('IN', 'OUT', 'WASTE', 'ADJUST', 'RETURN')",
            name="ck_stock_txn_type",
        ),
        Index("idx_stock_tenant", "tenant_id"),
        Index("idx_stock_ingredient", "ingredient_id"),
        Index("idx_stock_date", "created_at"),
        Index("idx_stock_type", "transaction_type"),
    )


# ---------------------------------------------------------------------------
# N5. WASTAGE_LOGS — Food Waste Tracking
# ---------------------------------------------------------------------------
class WastageLog(Base):
    __tablename__ = "wastage_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    ingredient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False
    )
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    reason: Mapped[str] = mapped_column(String(50), nullable=False)
    estimated_cost: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    ingredient: Mapped["Ingredient"] = relationship(back_populates="wastage_logs")

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_waste_qty"),
        CheckConstraint(
            "reason IN ('EXPIRED', 'SPOILED', 'OVERPRODUCTION', 'DAMAGED', 'SPILLED', 'OTHER')",
            name="ck_waste_reason",
        ),
        Index("idx_waste_tenant", "tenant_id"),
        Index("idx_waste_ingredient", "ingredient_id"),
        Index("idx_waste_date", "created_at"),
    )


# ---------------------------------------------------------------------------
# N6. SUPPLIERS — Vendor Directory
# ---------------------------------------------------------------------------
class Supplier(Base):
    __tablename__ = "suppliers"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    contact_person: Mapped[str | None] = mapped_column(String(100), nullable=True)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    email: Mapped[str | None] = mapped_column(String(100), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    gstin: Mapped[str | None] = mapped_column(String(15), nullable=True)
    lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    rating: Mapped[Decimal] = mapped_column(Numeric(3, 1), nullable=False, default=Decimal("5.0"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    purchase_orders: Mapped[list["PurchaseOrder"]] = relationship(back_populates="supplier")

    __table_args__ = (
        Index("idx_supplier_tenant", "tenant_id"),
    )


# ---------------------------------------------------------------------------
# N7. PURCHASE_ORDERS — Procurement
# ---------------------------------------------------------------------------
class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    supplier_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("suppliers.id"), nullable=False
    )
    po_number: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="DRAFT")
    items: Mapped[dict] = mapped_column(JSONB, nullable=False, default=list)  # [{ingredient_id, qty, unit_cost}]
    total_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    ordered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expected_delivery: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    supplier: Mapped["Supplier"] = relationship(back_populates="purchase_orders")

    __table_args__ = (
        CheckConstraint(
            "status IN ('DRAFT', 'ORDERED', 'SHIPPED', 'RECEIVED', 'CANCELLED')",
            name="ck_po_status",
        ),
        Index("idx_po_tenant", "tenant_id"),
        Index("idx_po_supplier", "supplier_id"),
        Index("idx_po_status", "status"),
    )


# ---------------------------------------------------------------------------
# N8. STAFF — Employee Directory
# ---------------------------------------------------------------------------
class Staff(Base):
    __tablename__ = "staff"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    email: Mapped[str | None] = mapped_column(String(100), nullable=True)
    role: Mapped[str] = mapped_column(String(30), nullable=False, default="waiter")
    skills: Mapped[dict | None] = mapped_column(JSONB, nullable=True)  # ["tandoor", "bar", "billing"]
    hourly_rate: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False, default=Decimal("0.00"))
    max_hours_per_day: Mapped[int] = mapped_column(Integer, nullable=False, default=8)
    emergency_contact: Mapped[str | None] = mapped_column(String(20), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    shifts: Mapped[list["Shift"]] = relationship(back_populates="staff_member")
    attendance_records: Mapped[list["Attendance"]] = relationship(back_populates="staff_member")
    performance_records: Mapped[list["StaffPerformance"]] = relationship(back_populates="staff_member")

    __table_args__ = (
        CheckConstraint(
            "role IN ('owner', 'manager', 'chef', 'waiter', 'cashier', 'host', 'bartender', 'cleaner')",
            name="ck_staff_role",
        ),
        Index("idx_staff_tenant", "tenant_id"),
        Index("idx_staff_role", "role"),
    )


# ---------------------------------------------------------------------------
# N9. SHIFTS — Shift Assignments
# ---------------------------------------------------------------------------
class Shift(Base):
    __tablename__ = "shifts"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    staff_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("staff.id", ondelete="CASCADE"), nullable=False
    )
    shift_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    start_time: Mapped[str] = mapped_column(String(5), nullable=False)  # "09:00"
    end_time: Mapped[str] = mapped_column(String(5), nullable=False)    # "17:00"
    station: Mapped[str | None] = mapped_column(String(30), nullable=True)  # "hot_kitchen", "bar", "floor"
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="SCHEDULED")
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    staff_member: Mapped["Staff"] = relationship(back_populates="shifts")

    __table_args__ = (
        CheckConstraint(
            "status IN ('SCHEDULED', 'ACTIVE', 'COMPLETED', 'ABSENT', 'CANCELLED')",
            name="ck_shift_status",
        ),
        Index("idx_shift_tenant", "tenant_id"),
        Index("idx_shift_staff", "staff_id"),
        Index("idx_shift_date", "shift_date"),
    )


# ---------------------------------------------------------------------------
# N10. ATTENDANCE — Clock In/Out Records
# ---------------------------------------------------------------------------
class Attendance(Base):
    __tablename__ = "attendance"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    staff_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("staff.id", ondelete="CASCADE"), nullable=False
    )
    clock_in: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    clock_out: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    hours_worked: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    overtime_hours: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("0.00"))
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="CLOCKED_IN")
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)

    # Relationships
    staff_member: Mapped["Staff"] = relationship(back_populates="attendance_records")

    __table_args__ = (
        CheckConstraint(
            "status IN ('CLOCKED_IN', 'CLOCKED_OUT', 'ABSENT', 'HALF_DAY')",
            name="ck_attendance_status",
        ),
        Index("idx_attendance_tenant", "tenant_id"),
        Index("idx_attendance_staff", "staff_id"),
        Index("idx_attendance_date", "clock_in"),
    )


# ---------------------------------------------------------------------------
# N11. STAFF_PERFORMANCE — Performance Metrics
# ---------------------------------------------------------------------------
class StaffPerformance(Base):
    __tablename__ = "staff_performance"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    staff_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("staff.id", ondelete="CASCADE"), nullable=False
    )
    performance_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    orders_served: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_revenue: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    avg_service_time_min: Mapped[Decimal] = mapped_column(Numeric(5, 1), nullable=False, default=Decimal("0.0"))
    customer_rating_avg: Mapped[Decimal | None] = mapped_column(Numeric(3, 1), nullable=True)
    on_time_delivery_pct: Mapped[Decimal] = mapped_column(Numeric(5, 1), nullable=False, default=Decimal("100.0"))

    # Relationships
    staff_member: Mapped["Staff"] = relationship(back_populates="performance_records")

    __table_args__ = (
        UniqueConstraint("staff_id", "performance_date", name="uq_perf_staff_date"),
        Index("idx_perf_tenant", "tenant_id"),
        Index("idx_perf_staff", "staff_id"),
        Index("idx_perf_date", "performance_date"),
    )


# ---------------------------------------------------------------------------
# N12. REVIEW_ANALYSIS — NLP-Processed Review Insights
# ---------------------------------------------------------------------------
class ReviewAnalysis(Base):
    __tablename__ = "review_analysis"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    review_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("reviews.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False
    )
    sentiment: Mapped[str] = mapped_column(String(20), nullable=False)  # POSITIVE, NEGATIVE, NEUTRAL, MIXED
    sentiment_confidence: Mapped[Decimal] = mapped_column(Numeric(4, 3), nullable=False)
    textblob_polarity: Mapped[Decimal | None] = mapped_column(Numeric(5, 3), nullable=True)
    topics: Mapped[dict | None] = mapped_column(JSONB, nullable=True)  # [{topic, score, sentiment}]
    key_phrases: Mapped[dict | None] = mapped_column(JSONB, nullable=True)  # ["great food", "slow service"]
    language_detected: Mapped[str | None] = mapped_column(String(10), nullable=True)  # "en", "ta", "hi"
    processed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        CheckConstraint(
            "sentiment IN ('POSITIVE', 'NEGATIVE', 'NEUTRAL', 'MIXED')",
            name="ck_review_sentiment",
        ),
        Index("idx_review_analysis_tenant", "tenant_id"),
        Index("idx_review_analysis_sentiment", "sentiment"),
    )

