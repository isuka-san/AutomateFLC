from pydantic import BaseModel
from datetime import datetime
from app.models.tweet import TweetStatus, TweetType


class TweetCreate(BaseModel):
    twitter_account_id: int
    content: str
    tweet_type: TweetType = TweetType.SINGLE
    scheduled_at: datetime | None = None
    media_urls: str | None = None
    thread_group_id: str | None = None
    thread_order: int = 0


class TweetResponse(BaseModel):
    id: int
    twitter_account_id: int
    content: str
    tweet_type: TweetType
    status: TweetStatus
    scheduled_at: datetime | None
    posted_at: datetime | None
    twitter_tweet_id: str | None
    thread_order: int
    thread_group_id: str | None
    media_urls: str | None
    likes_count: int
    retweets_count: int
    replies_count: int
    views_count: int
    error_message: str | None
    ai_generated: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TweetUpdate(BaseModel):
    content: str | None = None
    scheduled_at: datetime | None = None
    status: TweetStatus | None = None


class ThreadCreate(BaseModel):
    twitter_account_id: int
    tweets: list[str]
    scheduled_at: datetime | None = None


class AITweetRequest(BaseModel):
    topic: str
    style: str = "engaging"
    language: str = "fr"
    count: int = 5
    max_length: int = 280
    include_hashtags: bool = True
    thread_mode: bool = False
    thread_count: int = 5


class AITweetResponse(BaseModel):
    tweets: list[str]
    topic: str
    style: str
