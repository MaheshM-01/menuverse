"""
SQLAlchemy ORM Models for Kitchen Order Ticket (KOT) & KDS Engine.

Part of Neuralz 4D MenuKit Kitchen Operations Platform.
Following Agentic Awesome Skills (AAS) Phase 3 Database & Check Constraint Governance.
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


# ---------------------------------------------------------------------------
# K1. KITCHEN STATIONS - Dynamic Station Management
# ---------------------------------------------------------------------------
class KitchenStation(Base):
    """
    Physical or logical kitchen station (e.g. Hot Kitchen, Tandoor, Bar, Expo).
    Replaces hardcoded static dictionaries with DB-backed management.
    """
    __tablename__ = "kitchen_stations"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    station_type: Mapped[str] = mapped_column(
        String(50), nullable=False, default="hot_kitchen"
    )  # grill, fry, cold, tandoor, bar, expo, dessert, hot_kitchen, salad
    capacity: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    categories: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    language_code: Mapped[str] = mapped_column(String(10), nullable=False, default="en")
    printer_ip: Mapped[str | None] = mapped_column(String(50), nullable=True)
    printer_port: Mapped[int] = mapped_column(Integer, nullable=False, default=9100)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    tickets: Mapped[list["KOTTicket"]] = relationship(
        back_populates="station", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("idx_kitchen_stations_tenant_active", "tenant_id", "is_active"),
        CheckConstraint(
            "station_type IN ('grill', 'fry', 'cold', 'tandoor', 'bar', 'expo', 'dessert', 'hot_kitchen', 'salad')",
            name="ck_kitchen_station_type",
        ),
    )


# ---------------------------------------------------------------------------
# K2. TABLE SESSIONS - Table Turn Time Tracking (Gap Fix #6)
# ---------------------------------------------------------------------------
class TableSession(Base):
    """
    Tracks dining lifecycle for a table from seated to departure.
    Enables table turn analytics and dining delay alerts.
    """
    __tablename__ = "table_sessions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    table_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("tables.id"), nullable=False, index=True
    )
    pax_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    seated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    first_order_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    first_course_served_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_course_served_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    check_requested_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    paid_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    total_turn_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)

    __table_args__ = (
        Index("idx_table_sessions_tenant_seated", "tenant_id", "seated_at"),
    )


# ---------------------------------------------------------------------------
# K3. KOT TICKETS - Core Unit of Kitchen Display Work
# ---------------------------------------------------------------------------
class KOTTicket(Base):
    """
    Individual ticket routed to a specific kitchen station for an order.
    Contains station-specific items, live status, priority score, and prep timestamps.
    """
    __tablename__ = "kot_tickets"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    station_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("kitchen_stations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ticket_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="PENDING"
    )  # PENDING -> IN_PROGRESS -> READY -> BUMPED
    priority_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    predicted_prep_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    actual_prep_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    assigned_chef_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=True
    )
    items_json: Mapped[list[dict]] = mapped_column(
        JSONB, nullable=False, default=list
    )  # [{dish_id, name, qty, modifiers, notes, status, started_at, ready_at}]
    started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    bumped_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    station: Mapped["KitchenStation"] = relationship(back_populates="tickets")

    __table_args__ = (
        Index("idx_kot_tickets_station_status", "station_id", "status"),
        Index("idx_kot_tickets_order", "order_id"),
        CheckConstraint(
            "status IN ('PENDING', 'IN_PROGRESS', 'READY', 'BUMPED', 'CANCELLED')",
            name="ck_kot_ticket_status",
        ),
    )


# ---------------------------------------------------------------------------
# K4. ORDER AUDIT LOG - Append-Only Traceability (AAS Governance)
# ---------------------------------------------------------------------------
class OrderAuditLog(Base):
    """
    Append-only audit trail logging every state change, modification, and tap.
    Guarantees forensic compliance and ML ground truth tracking.
    """
    __tablename__ = "order_audit_log"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    action: Mapped[str] = mapped_column(String(50), nullable=False)
    # Actions: ORDER_PLACED, ITEM_STARTED, ITEM_READY, ORDER_READY, ORDER_SERVED,
    # ORDER_PAID, ORDER_CANCELLED, ITEM_ADDED, ITEM_REMOVED, ITEM_REROUTED,
    # ORDER_MODIFIED, DISH_86D, TICKET_BUMPED, AUTO_BUMPED
    details: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    performed_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    performed_by_role: Mapped[str | None] = mapped_column(String(50), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(
        String(100), unique=True, nullable=True, index=True
    )
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        Index("idx_order_audit_log_order_ts", "order_id", "timestamp"),
        Index("idx_order_audit_log_tenant_action", "tenant_id", "action"),
    )


# ---------------------------------------------------------------------------
# K5. AGGREGATOR MENU MAPPING - Swiggy & Zomato Catalog Translation
# ---------------------------------------------------------------------------
class AggregatorMenuMapping(Base):
    """
    Maps external aggregator IDs (Swiggy / Zomato) to internal MenuKit dish IDs.
    Handles price reconciliation and modifier translations.
    """
    __tablename__ = "aggregator_menu_mappings"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    aggregator: Mapped[str] = mapped_column(String(20), nullable=False)  # swiggy, zomato
    external_item_id: Mapped[str] = mapped_column(String(100), nullable=False)
    external_item_name: Mapped[str] = mapped_column(String(200), nullable=False)
    dish_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("dishes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    external_price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        UniqueConstraint("tenant_id", "aggregator", "external_item_id", name="uq_aggregator_item"),
    )
