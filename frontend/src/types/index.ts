export interface User {
  id: number
  email: string
  username: string
  is_active: boolean
  is_premium: boolean
  created_at: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}

export interface TwitterAccount {
  id: number
  username: string
  display_name: string | null
  is_active: boolean
  is_authenticated: boolean
  last_login: string | null
  followers_count: number
  following_count: number
  tweets_count: number
  created_at: string
}

export type TweetStatus = "draft" | "scheduled" | "posting" | "posted" | "failed"
export type TweetType = "single" | "thread" | "reply" | "retweet"

export interface Tweet {
  id: number
  twitter_account_id: number
  content: string
  tweet_type: TweetType
  status: TweetStatus
  scheduled_at: string | null
  posted_at: string | null
  twitter_tweet_id: string | null
  thread_order: number
  thread_group_id: string | null
  media_urls: string | null
  likes_count: number
  retweets_count: number
  replies_count: number
  views_count: number
  error_message: string | null
  ai_generated: boolean
  created_at: string
}

export type EngagementAction = "like" | "retweet" | "follow" | "reply"

export interface EngagementRule {
  id: number
  twitter_account_id: number
  name: string
  action: EngagementAction
  keywords: string
  hashtags: string | null
  target_accounts: string | null
  max_actions_per_hour: number
  max_actions_per_day: number
  is_active: boolean
  actions_today: number
  last_action_at: string | null
  reply_template: string | null
  use_ai_replies: boolean
  created_at: string
}

export interface AnalyticsSummary {
  total_tweets_posted: number
  total_likes_sent: number
  total_retweets_sent: number
  total_follows_sent: number
  total_replies_sent: number
  tweets_today: number
  engagement_today: number
  followers_gained: number
  followers_lost: number
}

export interface DailyStats {
  date: string
  tweets: number
  likes: number
  retweets: number
  follows: number
  replies: number
}

export interface AITweetRequest {
  topic: string
  style: string
  language: string
  count: number
  max_length: number
  include_hashtags: boolean
  thread_mode: boolean
  thread_count: number
}

export interface AITweetResponse {
  tweets: string[]
  topic: string
  style: string
}
