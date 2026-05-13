from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.twitter_account import TwitterAccount
from app.models.engagement_rule import EngagementRule
from app.schemas.engagement import EngagementRuleCreate, EngagementRuleResponse, EngagementRuleUpdate

router = APIRouter(prefix="/engagement", tags=["engagement"])


@router.get("/rules", response_model=list[EngagementRuleResponse])
async def list_rules(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(EngagementRule).where(EngagementRule.user_id == current_user.id)
    )
    return [EngagementRuleResponse.model_validate(r) for r in result.scalars().all()]


@router.post("/rules", response_model=EngagementRuleResponse, status_code=status.HTTP_201_CREATED)
async def create_rule(
    data: EngagementRuleCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(TwitterAccount).where(
            TwitterAccount.id == data.twitter_account_id,
            TwitterAccount.user_id == current_user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Twitter account not found")

    rule = EngagementRule(
        user_id=current_user.id,
        **data.model_dump(),
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return EngagementRuleResponse.model_validate(rule)


@router.patch("/rules/{rule_id}", response_model=EngagementRuleResponse)
async def update_rule(
    rule_id: int,
    data: EngagementRuleUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(EngagementRule).where(
            EngagementRule.id == rule_id,
            EngagementRule.user_id == current_user.id,
        )
    )
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(rule, field, value)

    await db.commit()
    await db.refresh(rule)
    return EngagementRuleResponse.model_validate(rule)


@router.delete("/rules/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_rule(
    rule_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(EngagementRule).where(
            EngagementRule.id == rule_id,
            EngagementRule.user_id == current_user.id,
        )
    )
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    await db.delete(rule)
    await db.commit()


@router.post("/rules/{rule_id}/toggle")
async def toggle_rule(
    rule_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(EngagementRule).where(
            EngagementRule.id == rule_id,
            EngagementRule.user_id == current_user.id,
        )
    )
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    rule.is_active = not rule.is_active
    await db.commit()
    return {"is_active": rule.is_active}
