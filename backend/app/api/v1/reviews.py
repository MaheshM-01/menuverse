"""Review submission endpoint."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db
from app.db.models import Review
from app.schemas.review_schema import ReviewCreate, ReviewResponse

router = APIRouter(prefix="/reviews", tags=["Reviews"])


@router.post("", response_model=ReviewResponse, status_code=status.HTTP_201_CREATED)
async def submit_review(
    body: ReviewCreate,
    db: AsyncSession = Depends(get_db),
):
    """Submit a 5-star review after payment."""
    review = Review(
        id=uuid.uuid4(),
        order_id=body.order_id,
        customer_id=body.customer_id,
        table_id=body.table_id,
        rating=body.rating,
        comment=body.comment,
    )
    db.add(review)
    await db.flush()

    return ReviewResponse(
        id=review.id,
        order_id=review.order_id,
        rating=review.rating,
        comment=review.comment,
    )
