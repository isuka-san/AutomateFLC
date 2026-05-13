from pydantic import BaseModel
from datetime import datetime


class TwitterAccountCreate(BaseModel):
    username: str
    email: str
    password: str
    display_name: str | None = None


class TwitterAccountResponse(BaseModel):
    id: int
    username: str
    display_name: str | None
    is_active: bool
    is_authenticated: bool
    last_login: datetime | None
    followers_count: int
    following_count: int
    tweets_count: int
    created_at: datetime

    model_config = {"from_attributes": True}


class TwitterAccountUpdate(BaseModel):
    display_name: str | None = None
    is_active: bool | None = None
