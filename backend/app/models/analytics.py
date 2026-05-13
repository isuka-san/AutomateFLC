from datetime import datetime, timezone

from sqlalchemy import String, DateTime, Integer, ForeignKey, Enum
from sqlalchemy.orm import Mapped, mapped_column, relationship
import enum

from app.core.database import Base


class EventType(str, enum.Enum):
    TWEET_POSTED = "tweet_posted"
    TWEET_FAILED = "tweet_failed"
    LIKE_SENT = "like_sent"
    RETWEET_SENT = "retweet_sent"
    FOLLOW_SENT = "follow_sent"
    REPLY_SENT = "reply_sent"
    FOLLOWER_GAINED = "follower_gained"
    FOLLOWER_LOST = "follower_lost"
    LOGIN_SUCCESS = "login_success"
    LOGIN_FAILED = "login_failed"


class AnalyticsEvent(Base):
    __tablename__ = "analytics_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    twitter_account_id: Mapped[int] = mapped_column(Integer, ForeignKey("twitter_accounts.id"), nullable=False)
    event_type: Mapped[EventType] = mapped_column(Enum(EventType), nullable=False)
    details: Mapped[str | None] = mapped_column(String(500), nullable=True)
    value: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))

    twitter_account = relationship("TwitterAccount", back_populates="analytics")
