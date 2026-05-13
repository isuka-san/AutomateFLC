from pydantic import BaseModel
from datetime import datetime
from app.models.engagement_rule import EngagementAction


class EngagementRuleCreate(BaseModel):
    twitter_account_id: int
    name: str
    action: EngagementAction
    keywords: str
    hashtags: str | None = None
    target_accounts: str | None = None
    max_actions_per_hour: int = 10
    max_actions_per_day: int = 100
    reply_template: str | None = None
    use_ai_replies: bool = False


class EngagementRuleResponse(BaseModel):
    id: int
    twitter_account_id: int
    name: str
    action: EngagementAction
    keywords: str
    hashtags: str | None
    target_accounts: str | None
    max_actions_per_hour: int
    max_actions_per_day: int
    is_active: bool
    actions_today: int
    last_action_at: datetime | None
    reply_template: str | None
    use_ai_replies: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class EngagementRuleUpdate(BaseModel):
    name: str | None = None
    keywords: str | None = None
    hashtags: str | None = None
    target_accounts: str | None = None
    max_actions_per_hour: int | None = None
    max_actions_per_day: int | None = None
    is_active: bool | None = None
    reply_template: str | None = None
    use_ai_replies: bool | None = None
