import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.tweet import Tweet, TweetStatus, TweetType
from app.models.twitter_account import TwitterAccount
from app.schemas.tweet import (
    TweetCreate, TweetResponse, TweetUpdate,
    ThreadCreate, AITweetRequest, AITweetResponse,
)
from app.services.ai_service import ai_service

router = APIRouter(prefix="/tweets", tags=["tweets"])


@router.get("/", response_model=list[TweetResponse])
async def list_tweets(
    status_filter: TweetStatus | None = Query(None, alias="status"),
    account_id: int | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(Tweet).where(Tweet.user_id == current_user.id)
    if status_filter:
        query = query.where(Tweet.status == status_filter)
    if account_id:
        query = query.where(Tweet.twitter_account_id == account_id)
    query = query.order_by(Tweet.created_at.desc())

    result = await db.execute(query)
    return [TweetResponse.model_validate(t) for t in result.scalars().all()]


@router.post("/", response_model=TweetResponse, status_code=status.HTTP_201_CREATED)
async def create_tweet(
    data: TweetCreate,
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

    tweet_status = TweetStatus.SCHEDULED if data.scheduled_at else TweetStatus.DRAFT

    tweet = Tweet(
        user_id=current_user.id,
        twitter_account_id=data.twitter_account_id,
        content=data.content,
        tweet_type=data.tweet_type,
        status=tweet_status,
        scheduled_at=data.scheduled_at,
        media_urls=data.media_urls,
        thread_group_id=data.thread_group_id,
        thread_order=data.thread_order,
    )
    db.add(tweet)
    await db.commit()
    await db.refresh(tweet)
    return TweetResponse.model_validate(tweet)


@router.post("/thread", response_model=list[TweetResponse], status_code=status.HTTP_201_CREATED)
async def create_thread(
    data: ThreadCreate,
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

    thread_group_id = str(uuid.uuid4())[:8]
    tweet_status = TweetStatus.SCHEDULED if data.scheduled_at else TweetStatus.DRAFT
    tweets = []

    for i, content in enumerate(data.tweets):
        tweet = Tweet(
            user_id=current_user.id,
            twitter_account_id=data.twitter_account_id,
            content=content,
            tweet_type=TweetType.THREAD,
            status=tweet_status,
            scheduled_at=data.scheduled_at,
            thread_group_id=thread_group_id,
            thread_order=i,
        )
        db.add(tweet)
        tweets.append(tweet)

    await db.commit()
    for t in tweets:
        await db.refresh(t)

    return [TweetResponse.model_validate(t) for t in tweets]


@router.patch("/{tweet_id}", response_model=TweetResponse)
async def update_tweet(
    tweet_id: int,
    data: TweetUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Tweet).where(Tweet.id == tweet_id, Tweet.user_id == current_user.id)
    )
    tweet = result.scalar_one_or_none()
    if not tweet:
        raise HTTPException(status_code=404, detail="Tweet not found")

    if tweet.status == TweetStatus.POSTED:
        raise HTTPException(status_code=400, detail="Cannot edit a posted tweet")

    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(tweet, field, value)

    await db.commit()
    await db.refresh(tweet)
    return TweetResponse.model_validate(tweet)


@router.delete("/{tweet_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tweet(
    tweet_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Tweet).where(Tweet.id == tweet_id, Tweet.user_id == current_user.id)
    )
    tweet = result.scalar_one_or_none()
    if not tweet:
        raise HTTPException(status_code=404, detail="Tweet not found")

    await db.delete(tweet)
    await db.commit()


@router.post("/{tweet_id}/post-now")
async def post_tweet_now(
    tweet_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Tweet).where(Tweet.id == tweet_id, Tweet.user_id == current_user.id)
    )
    tweet = result.scalar_one_or_none()
    if not tweet:
        raise HTTPException(status_code=404, detail="Tweet not found")

    if tweet.status == TweetStatus.POSTED:
        raise HTTPException(status_code=400, detail="Tweet already posted")

    from app.tasks.scheduler import post_single_tweet
    success = await post_single_tweet(tweet.id, db)

    if success:
        return {"status": "posted", "message": "Tweet posted successfully"}
    raise HTTPException(status_code=500, detail="Failed to post tweet")


@router.post("/ai/generate", response_model=AITweetResponse)
async def generate_ai_tweets(
    data: AITweetRequest,
    current_user: User = Depends(get_current_user),
):
    if data.thread_mode:
        tweets = await ai_service.generate_thread(
            topic=data.topic,
            style=data.style,
            language=data.language,
            tweet_count=data.thread_count,
        )
    else:
        tweets = await ai_service.generate_tweets(
            topic=data.topic,
            style=data.style,
            language=data.language,
            count=data.count,
            max_length=data.max_length,
            include_hashtags=data.include_hashtags,
        )

    return AITweetResponse(tweets=tweets, topic=data.topic, style=data.style)
