import anthropic
import json
import logging

from app.core.config import settings

logger = logging.getLogger(__name__)


class AIService:
    def __init__(self):
        self.client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)

    async def generate_tweets(
        self,
        topic: str,
        style: str = "engaging",
        language: str = "fr",
        count: int = 5,
        max_length: int = 280,
        include_hashtags: bool = True,
    ) -> list[str]:
        hashtag_instruction = "Inclus 2-3 hashtags pertinents." if include_hashtags else "N'inclus AUCUN hashtag."

        prompt = f"""Tu es un expert en copywriting pour Twitter/X. Génère exactement {count} tweets sur le sujet suivant.

Sujet : {topic}
Style : {style}
Langue : {"Français" if language == "fr" else "English"}
Longueur max par tweet : {max_length} caractères
{hashtag_instruction}

Règles :
- Chaque tweet doit être unique et apporter une valeur différente
- Utilise des hooks accrocheurs (questions, chiffres, controverses, storytelling)
- Varie les formats : question, affirmation, liste, citation, anecdote
- Sois authentique et conversationnel, pas corporate
- Maximise l'engagement (likes, retweets, réponses)

Réponds UNIQUEMENT avec un tableau JSON de strings, sans aucune explication.
Exemple : ["tweet 1", "tweet 2", "tweet 3"]"""

        try:
            message = self.client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=2048,
                messages=[{"role": "user", "content": prompt}],
            )

            response_text = message.content[0].text.strip()
            if response_text.startswith("```"):
                response_text = response_text.split("\n", 1)[1].rsplit("```", 1)[0].strip()

            tweets = json.loads(response_text)
            return [t for t in tweets if len(t) <= max_length][:count]

        except Exception as e:
            logger.error(f"AI tweet generation failed: {e}")
            return []

    async def generate_thread(
        self,
        topic: str,
        style: str = "educational",
        language: str = "fr",
        tweet_count: int = 5,
    ) -> list[str]:
        prompt = f"""Tu es un expert en création de threads Twitter/X viraux. Crée un thread de exactement {tweet_count} tweets.

Sujet : {topic}
Style : {style}
Langue : {"Français" if language == "fr" else "English"}

Règles :
- Le premier tweet doit être un HOOK irrésistible qui donne envie de lire la suite
- Chaque tweet fait max 280 caractères
- Utilise des emojis stratégiquement
- Le dernier tweet doit inclure un CTA (call to action) comme "Follow pour plus" ou "RT si tu es d'accord"
- Numérote chaque tweet (1/, 2/, etc.)
- Assure une progression logique et narrative

Réponds UNIQUEMENT avec un tableau JSON de strings, sans aucune explication."""

        try:
            message = self.client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=4096,
                messages=[{"role": "user", "content": prompt}],
            )

            response_text = message.content[0].text.strip()
            if response_text.startswith("```"):
                response_text = response_text.split("\n", 1)[1].rsplit("```", 1)[0].strip()

            return json.loads(response_text)

        except Exception as e:
            logger.error(f"AI thread generation failed: {e}")
            return []

    async def generate_reply(
        self,
        original_tweet: str,
        tone: str = "friendly",
        language: str = "fr",
    ) -> str:
        prompt = f"""Tu es un expert en engagement Twitter/X. Génère UNE réponse pertinente au tweet suivant.

Tweet original : "{original_tweet}"
Ton : {tone}
Langue : {"Français" if language == "fr" else "English"}

Règles :
- Max 280 caractères
- Sois pertinent et apporte de la valeur
- Ne sois pas générique ou spam
- Engage la conversation naturellement

Réponds UNIQUEMENT avec le texte de la réponse, rien d'autre."""

        try:
            message = self.client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=512,
                messages=[{"role": "user", "content": prompt}],
            )
            return message.content[0].text.strip()

        except Exception as e:
            logger.error(f"AI reply generation failed: {e}")
            return ""


ai_service = AIService()
