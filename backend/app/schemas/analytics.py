from pydantic import BaseModel
from datetime import datetime
from app.models.analytics import EventType


class AnalyticsEventResponse(BaseModel):
    id: int
    twitter_account_id: int
    event_type: EventType
    details: str | None
    value: int
    created_at: datetime

    model_config = {"from_attributes": True}


class AnalyticsSummary(BaseModel):
    total_tweets_posted: int
    total_likes_sent: int
    total_retweets_sent: int
    total_follows_sent: int
    total_replies_sent: int
    tweets_today: int
    engagement_today: int
    followers_gained: int
    followers_lost: int


class DailyStats(BaseModel):
    date: str
    tweets: int
    likes: int
    retweets: int
    follows: int
    replies: int
