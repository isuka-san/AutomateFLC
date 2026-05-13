from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.config import encrypt_value, decrypt_value
from app.models.user import User
from app.models.twitter_account import TwitterAccount
from app.models.analytics import AnalyticsEvent, EventType
from app.schemas.twitter_account import TwitterAccountCreate, TwitterAccountResponse, TwitterAccountUpdate
from app.automation.twitter_bot import TwitterBot

router = APIRouter(prefix="/twitter-accounts", tags=["twitter-accounts"])


@router.get("/", response_model=list[TwitterAccountResponse])
async def list_accounts(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(TwitterAccount).where(TwitterAccount.user_id == current_user.id)
    )
    return [TwitterAccountResponse.model_validate(a) for a in result.scalars().all()]


@router.post("/", response_model=TwitterAccountResponse, status_code=status.HTTP_201_CREATED)
async def add_account(
    data: TwitterAccountCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    account = TwitterAccount(
        user_id=current_user.id,
        username=data.username,
        display_name=data.display_name,
        encrypted_email=encrypt_value(data.email),
        encrypted_password=encrypt_value(data.password),
    )
    db.add(account)
    await db.commit()
    await db.refresh(account)
    return TwitterAccountResponse.model_validate(account)


@router.post("/{account_id}/login")
async def login_account(
    account_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(TwitterAccount).where(
            TwitterAccount.id == account_id,
            TwitterAccount.user_id == current_user.id,
        )
    )
    account = result.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")

    bot = TwitterBot(account.id)
    try:
        await bot.start()

        if await bot.is_logged_in():
            account.is_authenticated = True
            event = AnalyticsEvent(
                twitter_account_id=account.id,
                event_type=EventType.LOGIN_SUCCESS,
                details="Session restored",
            )
            db.add(event)
            await db.commit()
            return {"status": "already_authenticated", "message": "Session active"}

        email = decrypt_value(account.encrypted_email)
        password = decrypt_value(account.encrypted_password)
        success = await bot.login(account.username, password, email)

        if success:
            account.is_authenticated = True
            from datetime import datetime, timezone
            account.last_login = datetime.now(timezone.utc)
            event = AnalyticsEvent(
                twitter_account_id=account.id,
                event_type=EventType.LOGIN_SUCCESS,
                details="Fresh login",
            )
        else:
            account.is_authenticated = False
            event = AnalyticsEvent(
                twitter_account_id=account.id,
                event_type=EventType.LOGIN_FAILED,
                details="Login failed",
            )

        db.add(event)
        await db.commit()

        if success:
            return {"status": "success", "message": "Logged in successfully"}
        raise HTTPException(status_code=400, detail="Login failed")

    finally:
        await bot.stop()


@router.patch("/{account_id}", response_model=TwitterAccountResponse)
async def update_account(
    account_id: int,
    data: TwitterAccountUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(TwitterAccount).where(
            TwitterAccount.id == account_id,
            TwitterAccount.user_id == current_user.id,
        )
    )
    account = result.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")

    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(account, field, value)

    await db.commit()
    await db.refresh(account)
    return TwitterAccountResponse.model_validate(account)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(
    account_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(TwitterAccount).where(
            TwitterAccount.id == account_id,
            TwitterAccount.user_id == current_user.id,
        )
    )
    account = result.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")

    await db.delete(account)
    await db.commit()
