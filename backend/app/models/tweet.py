from datetime import datetime, timezone

from sqlalchemy import String, DateTime, Integer, ForeignKey, Text, Enum
from sqlalchemy.orm import Mapped, mapped_column, relationship
import enum

from app.core.database import Base


class TweetStatus(str, enum.Enum):
    DRAFT = "draft"
    SCHEDULED = "scheduled"
    POSTING = "posting"
    POSTED = "posted"
    FAILED = "failed"


class TweetType(str, enum.Enum):
    SINGLE = "single"
    THREAD = "thread"
    REPLY = "reply"
    RETWEET = "retweet"


class Tweet(Base):
    __tablename__ = "tweets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    twitter_account_id: Mapped[int] = mapped_column(Integer, ForeignKey("twitter_accounts.id"), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    tweet_type: Mapped[TweetType] = mapped_column(Enum(TweetType), default=TweetType.SINGLE)
    status: Mapped[TweetStatus] = mapped_column(Enum(TweetStatus), default=TweetStatus.DRAFT)
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    posted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    twitter_tweet_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    thread_order: Mapped[int] = mapped_column(Integer, default=0)
    thread_group_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    media_urls: Mapped[str | None] = mapped_column(Text, nullable=True)
    likes_count: Mapped[int] = mapped_column(Integer, default=0)
    retweets_count: Mapped[int] = mapped_column(Integer, default=0)
    replies_count: Mapped[int] = mapped_column(Integer, default=0)
    views_count: Mapped[int] = mapped_column(Integer, default=0)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_generated: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))

    owner = relationship("User", back_populates="tweets")
    twitter_account = relationship("TwitterAccount", back_populates="tweets")
