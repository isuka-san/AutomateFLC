import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import async_session
from app.core.config import decrypt_value
from app.models.tweet import Tweet, TweetStatus, TweetType
from app.models.twitter_account import TwitterAccount
from app.models.engagement_rule import EngagementRule, EngagementAction
from app.models.analytics import AnalyticsEvent, EventType
from app.automation.twitter_bot import TwitterBot

logger = logging.getLogger(__name__)


async def post_single_tweet(tweet_id: int, db: AsyncSession) -> bool:
    result = await db.execute(select(Tweet).where(Tweet.id == tweet_id))
    tweet = result.scalar_one_or_none()
    if not tweet:
        return False

    acc_result = await db.execute(
        select(TwitterAccount).where(TwitterAccount.id == tweet.twitter_account_id)
    )
    account = acc_result.scalar_one_or_none()
    if not account:
        return False

    tweet.status = TweetStatus.POSTING
    await db.commit()

    bot = TwitterBot(account.id)
    try:
        await bot.start()

        if not await bot.is_logged_in():
            email = decrypt_value(account.encrypted_email)
            password = decrypt_value(account.encrypted_password)
            logged_in = await bot.login(account.username, password, email)
            if not logged_in:
                tweet.status = TweetStatus.FAILED
                tweet.error_message = "Login failed"
                await db.commit()
                return False

        result_status = await bot.post_tweet(tweet.content)

        if result_status:
            tweet.status = TweetStatus.POSTED
            tweet.posted_at = datetime.now(timezone.utc)
            event = AnalyticsEvent(
                twitter_account_id=account.id,
                event_type=EventType.TWEET_POSTED,
                details=f"Tweet #{tweet.id}",
            )
            db.add(event)
        else:
            tweet.status = TweetStatus.FAILED
            tweet.error_message = "Post action failed"

        await db.commit()
        return result_status is not None

    except Exception as e:
        logger.error(f"Failed to post tweet {tweet_id}: {e}")
        tweet.status = TweetStatus.FAILED
        tweet.error_message = str(e)[:500]
        await db.commit()
        return False
    finally:
        await bot.stop()


async def process_scheduled_tweets():
    async with async_session() as db:
        now = datetime.now(timezone.utc)
        result = await db.execute(
            select(Tweet).where(
                Tweet.status == TweetStatus.SCHEDULED,
                Tweet.scheduled_at <= now,
                Tweet.thread_group_id.is_(None),
            ).order_by(Tweet.scheduled_at)
        )
        tweets = result.scalars().all()

        for tweet in tweets:
            await post_single_tweet(tweet.id, db)

        thread_result = await db.execute(
            select(Tweet).where(
                Tweet.status == TweetStatus.SCHEDULED,
                Tweet.scheduled_at <= now,
                Tweet.thread_group_id.isnot(None),
                Tweet.thread_order == 0,
            )
        )
        thread_starters = thread_result.scalars().all()

        for starter in thread_starters:
            all_in_thread = await db.execute(
                select(Tweet).where(
                    Tweet.thread_group_id == starter.thread_group_id
                ).order_by(Tweet.thread_order)
            )
            thread_tweets = all_in_thread.scalars().all()

            acc_result = await db.execute(
                select(TwitterAccount).where(TwitterAccount.id == starter.twitter_account_id)
            )
            account = acc_result.scalar_one_or_none()
            if not account:
                continue

            bot = TwitterBot(account.id)
            try:
                await bot.start()

                if not await bot.is_logged_in():
                    email = decrypt_value(account.encrypted_email)
                    password = decrypt_value(account.encrypted_password)
                    if not await bot.login(account.username, password, email):
                        for t in thread_tweets:
                            t.status = TweetStatus.FAILED
                            t.error_message = "Login failed"
                        await db.commit()
                        continue

                contents = [t.content for t in thread_tweets]
                success = await bot.post_thread(contents)

                posted_at = datetime.now(timezone.utc)
                for t in thread_tweets:
                    t.status = TweetStatus.POSTED if success else TweetStatus.FAILED
                    if success:
                        t.posted_at = posted_at

                if success:
                    event = AnalyticsEvent(
                        twitter_account_id=account.id,
                        event_type=EventType.TWEET_POSTED,
                        details=f"Thread {starter.thread_group_id} ({len(thread_tweets)} tweets)",
                    )
                    db.add(event)

                await db.commit()
            except Exception as e:
                logger.error(f"Failed to post thread {starter.thread_group_id}: {e}")
                for t in thread_tweets:
                    t.status = TweetStatus.FAILED
                    t.error_message = str(e)[:500]
                await db.commit()
            finally:
                await bot.stop()


async def process_engagement_rules():
    async with async_session() as db:
        result = await db.execute(
            select(EngagementRule).where(EngagementRule.is_active == True)
        )
        rules = result.scalars().all()

        for rule in rules:
            if rule.actions_today >= rule.max_actions_per_day:
                continue

            acc_result = await db.execute(
                select(TwitterAccount).where(TwitterAccount.id == rule.twitter_account_id)
            )
            account = acc_result.scalar_one_or_none()
            if not account or not account.is_authenticated:
                continue

            bot = TwitterBot(account.id)
            try:
                await bot.start()
                if not await bot.is_logged_in():
                    continue

                keywords = [k.strip() for k in rule.keywords.split(",")]
                for keyword in keywords[:3]:
                    tweets = await bot.search_tweets(keyword, count=5)
                    for tweet_data in tweets:
                        if rule.actions_today >= rule.max_actions_per_day:
                            break

                        url = tweet_data.get("url", "")
                        if not url:
                            continue

                        success = False
                        if rule.action == EngagementAction.LIKE:
                            success = await bot.like_tweet(url)
                            event_type = EventType.LIKE_SENT
                        elif rule.action == EngagementAction.RETWEET:
                            success = await bot.retweet(url)
                            event_type = EventType.RETWEET_SENT

                        if success:
                            rule.actions_today += 1
                            rule.last_action_at = datetime.now(timezone.utc)
                            event = AnalyticsEvent(
                                twitter_account_id=account.id,
                                event_type=event_type,
                                details=url,
                            )
                            db.add(event)

                await db.commit()

            except Exception as e:
                logger.error(f"Engagement rule {rule.id} failed: {e}")
            finally:
                await bot.stop()
