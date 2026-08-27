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
    service_charge_pct: Mapped[Decimal] = mapped_column(
        Numeric(4, 2), nullable=False, default=Decimal("5.00")
    )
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
            "status IN ('EMPTY', 'OCCUPIED_BROWSING', 'FOOD_COOKING', "
            "'FOOD_SERVED', 'AWAITING_PAYMENT', 'CASH_VERIFICATION', 'PAID')",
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
    is_veg: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_alcohol: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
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
# 13. PAYMENTS — Online Stripe & Cash Verification
# ---------------------------------------------------------------------------
class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id"), nullable=False
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id"), nullable=False
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    payment_method: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="PENDING"
    )
    stripe_payment_intent_id: Mapped[str | None] = mapped_column(
        String(255), nullable=True
    )
    stripe_txn_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    verified_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    # Relationships
    order: Mapped["Order"] = relationship(back_populates="payments")
    customer: Mapped["Customer"] = relationship(back_populates="payments")

    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_payments_amount"),
        CheckConstraint("payment_method IN ('STRIPE', 'CASH', 'UPI')", name="ck_payments_method"),
        CheckConstraint(
            "status IN ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED')",
            name="ck_payments_status",
        ),
        Index("idx_payments_order", "order_id"),
        Index("idx_payments_status", "status"),
        Index("idx_payments_method", "payment_method"),
        Index("idx_payments_date", "created_at"),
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

