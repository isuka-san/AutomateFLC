from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, cast, Date

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.twitter_account import TwitterAccount
from app.models.analytics import AnalyticsEvent, EventType
from app.models.tweet import Tweet, TweetStatus
from app.schemas.analytics import AnalyticsSummary, DailyStats, AnalyticsEventResponse

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/summary", response_model=AnalyticsSummary)
async def get_summary(
    account_id: int | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    account_ids_query = select(TwitterAccount.id).where(TwitterAccount.user_id == current_user.id)
    if account_id:
        account_ids_query = account_ids_query.where(TwitterAccount.id == account_id)

    result = await db.execute(account_ids_query)
    account_ids = [r for r in result.scalars().all()]

    if not account_ids:
        return AnalyticsSummary(
            total_tweets_posted=0, total_likes_sent=0, total_retweets_sent=0,
            total_follows_sent=0, total_replies_sent=0, tweets_today=0,
            engagement_today=0, followers_gained=0, followers_lost=0,
        )

    async def count_events(event_type: EventType) -> int:
        r = await db.execute(
            select(func.count(AnalyticsEvent.id)).where(
                AnalyticsEvent.twitter_account_id.in_(account_ids),
                AnalyticsEvent.event_type == event_type,
            )
        )
        return r.scalar() or 0

    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    tweets_today_result = await db.execute(
        select(func.count(Tweet.id)).where(
            Tweet.user_id == current_user.id,
            Tweet.status == TweetStatus.POSTED,
            Tweet.posted_at >= today,
        )
    )

    engagement_today_result = await db.execute(
        select(func.count(AnalyticsEvent.id)).where(
            AnalyticsEvent.twitter_account_id.in_(account_ids),
            AnalyticsEvent.created_at >= today,
        )
    )

    return AnalyticsSummary(
        total_tweets_posted=await count_events(EventType.TWEET_POSTED),
        total_likes_sent=await count_events(EventType.LIKE_SENT),
        total_retweets_sent=await count_events(EventType.RETWEET_SENT),
        total_follows_sent=await count_events(EventType.FOLLOW_SENT),
        total_replies_sent=await count_events(EventType.REPLY_SENT),
        tweets_today=tweets_today_result.scalar() or 0,
        engagement_today=engagement_today_result.scalar() or 0,
        followers_gained=await count_events(EventType.FOLLOWER_GAINED),
        followers_lost=await count_events(EventType.FOLLOWER_LOST),
    )


@router.get("/events", response_model=list[AnalyticsEventResponse])
async def list_events(
    account_id: int | None = None,
    limit: int = Query(50, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    account_ids_query = select(TwitterAccount.id).where(TwitterAccount.user_id == current_user.id)
    if account_id:
        account_ids_query = account_ids_query.where(TwitterAccount.id == account_id)

    result = await db.execute(account_ids_query)
    account_ids = [r for r in result.scalars().all()]

    events_result = await db.execute(
        select(AnalyticsEvent)
        .where(AnalyticsEvent.twitter_account_id.in_(account_ids))
        .order_by(AnalyticsEvent.created_at.desc())
        .limit(limit)
    )
    return [AnalyticsEventResponse.model_validate(e) for e in events_result.scalars().all()]


@router.get("/daily", response_model=list[DailyStats])
async def get_daily_stats(
    days: int = Query(30, le=90),
    account_id: int | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    account_ids_query = select(TwitterAccount.id).where(TwitterAccount.user_id == current_user.id)
    if account_id:
        account_ids_query = account_ids_query.where(TwitterAccount.id == account_id)

    result = await db.execute(account_ids_query)
    account_ids = [r for r in result.scalars().all()]

    since = datetime.now(timezone.utc) - timedelta(days=days)
    events_result = await db.execute(
        select(AnalyticsEvent).where(
            AnalyticsEvent.twitter_account_id.in_(account_ids),
            AnalyticsEvent.created_at >= since,
        )
    )
    events = events_result.scalars().all()

    daily_map: dict[str, DailyStats] = {}
    for event in events:
        day_key = event.created_at.strftime("%Y-%m-%d")
        if day_key not in daily_map:
            daily_map[day_key] = DailyStats(date=day_key, tweets=0, likes=0, retweets=0, follows=0, replies=0)

        stats = daily_map[day_key]
        if event.event_type == EventType.TWEET_POSTED:
            stats.tweets += 1
        elif event.event_type == EventType.LIKE_SENT:
            stats.likes += 1
        elif event.event_type == EventType.RETWEET_SENT:
            stats.retweets += 1
        elif event.event_type == EventType.FOLLOW_SENT:
            stats.follows += 1
        elif event.event_type == EventType.REPLY_SENT:
            stats.replies += 1

    return sorted(daily_map.values(), key=lambda x: x.date)
