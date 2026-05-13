from datetime import datetime, timezone

from sqlalchemy import String, Boolean, DateTime, Integer, ForeignKey, Text, Enum
from sqlalchemy.orm import Mapped, mapped_column, relationship
import enum

from app.core.database import Base


class EngagementAction(str, enum.Enum):
    LIKE = "like"
    RETWEET = "retweet"
    FOLLOW = "follow"
    REPLY = "reply"


class EngagementRule(Base):
    __tablename__ = "engagement_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    twitter_account_id: Mapped[int] = mapped_column(Integer, ForeignKey("twitter_accounts.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    action: Mapped[EngagementAction] = mapped_column(Enum(EngagementAction), nullable=False)
    keywords: Mapped[str] = mapped_column(Text, nullable=False)
    hashtags: Mapped[str | None] = mapped_column(Text, nullable=True)
    target_accounts: Mapped[str | None] = mapped_column(Text, nullable=True)
    max_actions_per_hour: Mapped[int] = mapped_column(Integer, default=10)
    max_actions_per_day: Mapped[int] = mapped_column(Integer, default=100)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    actions_today: Mapped[int] = mapped_column(Integer, default=0)
    last_action_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    reply_template: Mapped[str | None] = mapped_column(Text, nullable=True)
    use_ai_replies: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))

    owner = relationship("User", back_populates="engagement_rules")
    twitter_account = relationship("TwitterAccount", back_populates="engagement_rules")
