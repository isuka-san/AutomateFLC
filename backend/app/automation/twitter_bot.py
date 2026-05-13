import asyncio
import json
import logging
import random
from datetime import datetime, timezone
from pathlib import Path

from playwright.async_api import async_playwright, Browser, BrowserContext, Page

logger = logging.getLogger(__name__)

SESSIONS_DIR = Path("sessions")
SESSIONS_DIR.mkdir(exist_ok=True)


class TwitterBot:
    def __init__(self, account_id: int):
        self.account_id = account_id
        self.browser: Browser | None = None
        self.context: BrowserContext | None = None
        self.page: Page | None = None
        self._playwright = None

    async def _random_delay(self, min_s: float = 1.0, max_s: float = 3.0):
        await asyncio.sleep(random.uniform(min_s, max_s))

    def _session_path(self) -> Path:
        return SESSIONS_DIR / f"account_{self.account_id}.json"

    async def start(self):
        self._playwright = await async_playwright().start()
        self.browser = await self._playwright.chromium.launch(
            headless=True,
            args=[
                "--disable-blink-features=AutomationControlled",
                "--no-sandbox",
                "--disable-dev-shm-usage",
            ],
        )
        context_options = {
            "viewport": {"width": 1920, "height": 1080},
            "user_agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/120.0.0.0 Safari/537.36"
            ),
            "locale": "en-US",
            "timezone_id": "America/New_York",
        }

        session_path = self._session_path()
        if session_path.exists():
            storage = json.loads(session_path.read_text())
            context_options["storage_state"] = storage

        self.context = await self.browser.new_context(**context_options)
        await self.context.add_init_script(
            "Object.defineProperty(navigator, 'webdriver', {get: () => undefined})"
        )
        self.page = await self.context.new_page()

    async def stop(self):
        if self.context:
            try:
                storage = await self.context.storage_state()
                self._session_path().write_text(json.dumps(storage))
            except Exception:
                pass
        if self.browser:
            await self.browser.close()
        if self._playwright:
            await self._playwright.stop()

    async def login(self, username: str, password: str, email: str) -> bool:
        try:
            await self.page.goto("https://twitter.com/i/flow/login", wait_until="networkidle")
            await self._random_delay(2, 4)

            username_input = self.page.locator('input[autocomplete="username"]')
            await username_input.wait_for(state="visible", timeout=15000)
            await username_input.fill(username)
            await self._random_delay(0.5, 1.5)

            await self.page.locator('button:has-text("Next"), button:has-text("Suivant")').click()
            await self._random_delay(2, 4)

            email_input = self.page.locator('input[data-testid="ocfEnterTextTextInput"]')
            if await email_input.is_visible():
                await email_input.fill(email)
                await self._random_delay(0.5, 1)
                await self.page.locator('button:has-text("Next"), button:has-text("Suivant")').click()
                await self._random_delay(2, 3)

            password_input = self.page.locator('input[type="password"]')
            await password_input.wait_for(state="visible", timeout=10000)
            await password_input.fill(password)
            await self._random_delay(0.5, 1.5)

            await self.page.locator('button[data-testid="LoginForm_Login_Button"]').click()
            await self._random_delay(3, 5)

            await self.page.wait_for_url("**/home", timeout=15000)

            storage = await self.context.storage_state()
            self._session_path().write_text(json.dumps(storage))

            logger.info(f"Login successful for account {self.account_id}")
            return True

        except Exception as e:
            logger.error(f"Login failed for account {self.account_id}: {e}")
            return False

    async def is_logged_in(self) -> bool:
        try:
            await self.page.goto("https://twitter.com/home", wait_until="networkidle")
            await self._random_delay(2, 3)
            return "/home" in self.page.url and "login" not in self.page.url
        except Exception:
            return False

    async def post_tweet(self, content: str, media_paths: list[str] | None = None) -> str | None:
        try:
            await self.page.goto("https://twitter.com/compose/tweet", wait_until="networkidle")
            await self._random_delay(2, 3)

            editor = self.page.locator('[data-testid="tweetTextarea_0"]')
            await editor.wait_for(state="visible", timeout=10000)
            await editor.click()
            await self._random_delay(0.3, 0.7)

            for char in content:
                await self.page.keyboard.type(char, delay=random.randint(20, 80))
                if random.random() < 0.05:
                    await self._random_delay(0.1, 0.3)

            if media_paths:
                file_input = self.page.locator('input[data-testid="fileInput"]')
                for path in media_paths:
                    await file_input.set_input_files(path)
                    await self._random_delay(1, 2)

            await self._random_delay(1, 2)

            post_button = self.page.locator('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]')
            await post_button.click()
            await self._random_delay(3, 5)

            logger.info(f"Tweet posted for account {self.account_id}")
            return "posted"

        except Exception as e:
            logger.error(f"Failed to post tweet for account {self.account_id}: {e}")
            return None

    async def post_thread(self, tweets: list[str]) -> bool:
        try:
            await self.page.goto("https://twitter.com/compose/tweet", wait_until="networkidle")
            await self._random_delay(2, 3)

            for i, tweet_content in enumerate(tweets):
                if i == 0:
                    editor = self.page.locator(f'[data-testid="tweetTextarea_{i}"]')
                else:
                    add_button = self.page.locator('[data-testid="addButton"]')
                    await add_button.click()
                    await self._random_delay(1, 2)
                    editor = self.page.locator(f'[data-testid="tweetTextarea_{i}"]')

                await editor.wait_for(state="visible", timeout=10000)
                await editor.click()
                await self._random_delay(0.3, 0.7)

                for char in tweet_content:
                    await self.page.keyboard.type(char, delay=random.randint(20, 80))

                await self._random_delay(0.5, 1)

            post_button = self.page.locator('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]')
            await post_button.click()
            await self._random_delay(3, 5)

            logger.info(f"Thread posted for account {self.account_id}")
            return True

        except Exception as e:
            logger.error(f"Failed to post thread for account {self.account_id}: {e}")
            return False

    async def like_tweet(self, tweet_url: str) -> bool:
        try:
            await self.page.goto(tweet_url, wait_until="networkidle")
            await self._random_delay(2, 3)

            like_button = self.page.locator('[data-testid="like"]').first
            if await like_button.is_visible():
                await like_button.click()
                await self._random_delay(1, 2)
                logger.info(f"Liked tweet: {tweet_url}")
                return True
            return False

        except Exception as e:
            logger.error(f"Failed to like tweet {tweet_url}: {e}")
            return False

    async def retweet(self, tweet_url: str) -> bool:
        try:
            await self.page.goto(tweet_url, wait_until="networkidle")
            await self._random_delay(2, 3)

            rt_button = self.page.locator('[data-testid="retweet"]').first
            if await rt_button.is_visible():
                await rt_button.click()
                await self._random_delay(0.5, 1)
                confirm = self.page.locator('[data-testid="retweetConfirm"]')
                await confirm.click()
                await self._random_delay(1, 2)
                logger.info(f"Retweeted: {tweet_url}")
                return True
            return False

        except Exception as e:
            logger.error(f"Failed to retweet {tweet_url}: {e}")
            return False

    async def follow_user(self, username: str) -> bool:
        try:
            await self.page.goto(f"https://twitter.com/{username}", wait_until="networkidle")
            await self._random_delay(2, 3)

            follow_button = self.page.locator('[data-testid="placementTracking"] [role="button"]').first
            text = await follow_button.text_content()
            if text and ("Follow" in text or "Suivre" in text):
                await follow_button.click()
                await self._random_delay(1, 2)
                logger.info(f"Followed user: {username}")
                return True
            return False

        except Exception as e:
            logger.error(f"Failed to follow {username}: {e}")
            return False

    async def search_tweets(self, query: str, count: int = 10) -> list[dict]:
        try:
            encoded_query = query.replace(" ", "%20")
            await self.page.goto(
                f"https://twitter.com/search?q={encoded_query}&src=typed_query&f=live",
                wait_until="networkidle",
            )
            await self._random_delay(3, 5)

            tweets = []
            articles = self.page.locator("article[data-testid='tweet']")
            article_count = await articles.count()

            for i in range(min(article_count, count)):
                article = articles.nth(i)
                try:
                    text_el = article.locator('[data-testid="tweetText"]')
                    text = await text_el.text_content() if await text_el.count() > 0 else ""

                    link_els = article.locator("a[href*='/status/']")
                    href = await link_els.first.get_attribute("href") if await link_els.count() > 0 else ""

                    tweets.append({
                        "text": text or "",
                        "url": f"https://twitter.com{href}" if href else "",
                    })
                except Exception:
                    continue

            return tweets

        except Exception as e:
            logger.error(f"Search failed for '{query}': {e}")
            return []

    async def get_profile_stats(self, username: str) -> dict:
        try:
            await self.page.goto(f"https://twitter.com/{username}", wait_until="networkidle")
            await self._random_delay(2, 3)

            followers_el = self.page.locator(f'a[href="/{username}/verified_followers"]')
            following_el = self.page.locator(f'a[href="/{username}/following"]')

            followers_text = await followers_el.text_content() if await followers_el.count() > 0 else "0"
            following_text = await following_el.text_content() if await following_el.count() > 0 else "0"

            return {
                "followers": followers_text,
                "following": following_text,
            }

        except Exception as e:
            logger.error(f"Failed to get stats for {username}: {e}")
            return {"followers": "0", "following": "0"}
