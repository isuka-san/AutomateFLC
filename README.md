# AutomateFLC

SaaS d'automatisation de réseaux sociaux. Commence par **Twitter/X** (sans API
officielle, via Playwright + session cookies), conçu pour accueillir ensuite
**YouTube, Instagram, TikTok** et la génération IA de visuels/vidéos.

## Features

- **Comptes multi-tenant** : chaque utilisateur connecte plusieurs comptes X
- **Publication sans API X** : automation navigateur Playwright (stealth), session
  via cookies chiffrés en base
- **Planification** : BullMQ + Redis, posts programmés à la minute près,
  tolérant aux redémarrages, retries exponentiels
- **Composer** : tweet simple, thread, media (images/vidéos), reply, quote
- **IA intégrée (100 % gratuite par défaut)** : génération de tweets/threads +
  classification de DMs via **Ollama local** (Qwen 2.5, Llama 3.x, Mistral…).
  Couche provider-agnostic : possibilité de basculer vers OpenAI-compatible
  (Groq/OpenRouter/LM Studio gratuits) ou Anthropic via `AI_PROVIDER`.
- **DMs à la demande** : envoi ciblé à un handle via le composer DM
- **Auto-reply intelligent** : polling de l'inbox, Claude classifie "client
  potentiel" et rédige la réponse, avec rate-limit, jitter humain, règles
  multiples par compte et logs détaillés
- **File d'attente & historique** : statut (pending / posted / failed), logs
- **Extensible** : interface `SocialPlatform` commune — brancher YouTube, Insta,
  TikTok revient à implémenter un adapter

## Architecture

```
┌──────────────┐        ┌──────────────┐        ┌─────────────────┐
│  Next.js UI  │─HTTP──▶│  Fastify API │──enq──▶│ BullMQ (Redis)  │
└──────────────┘        └──────┬───────┘        └────────┬────────┘
                               │                         │
                               ▼                         ▼
                        ┌──────────────┐          ┌──────────────┐
                        │  Postgres    │          │   Worker     │
                        │  (Prisma)    │◀─────────│  Playwright  │
                        └──────────────┘          └──────────────┘
```

## Quickstart

```bash
# 1. Dépendances locales (Docker pour Postgres + Redis)
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env            # renseigne ANTHROPIC_API_KEY, JWT_SECRET, ENCRYPTION_KEY
npm install
npx playwright install chromium
npm run db:migrate
npm run dev                     # API sur http://localhost:4000

# 3. Worker (terminal séparé)
cd backend
npm run worker

# 4. Frontend
cd frontend
cp .env.example .env.local
npm install
npm run dev                     # UI sur http://localhost:3000
```

## Connecter un compte X

L'API X étant fermée, on réutilise une session connectée du navigateur :

1. Connecte-toi à `x.com` dans Chrome
2. Extension "Cookie Editor" → exporte au format JSON
3. Dans l'UI → **Accounts → Add X account** → colle le JSON
4. Le backend chiffre (AES-256-GCM) la session et la stocke. Le worker s'en
   sert pour poster via Playwright en `storageState`.

Astuce : utilise un compte dédié. Variabilise les délais (déjà dans le code)
pour éviter les patterns trop mécaniques.

## DMs & Auto-reply

### Envoyer un DM à la demande

Dashboard → **Messages (DM)** → panneau de droite : tapes `@handle` et ton
message. Il est mis en file et envoyé par le worker via Playwright.

### Auto-reply clients

1. Dashboard → **Messages (DM)** : active le bouton **Polling** sur ton compte
   (le worker scanne l'inbox toutes les 5 min par défaut).
2. Dashboard → **Auto-reply** : crée une règle. Recommandé : `AI_CLASSIFY`.
   - Rédige ta persona dans `systemPrompt`.
   - Décris tes critères de "client potentiel" dans `clientSignals`.
   - Règle les gardes-fous : `maxRepliesPerDay`, `minDelaySec`/`maxDelaySec`
     (jitter humain), `replyOnlyOnce`.
3. Quand un nouveau DM arrive :
   - Claude classifie (client potentiel ? tags ? shouldReply ?)
   - Si oui, la réponse est générée et programmée avec un délai aléatoire
   - Le worker l'envoie comme n'importe quel DM, tout est tracé dans les logs.

## Choix du provider IA (gratuit et fiable)

Défini par `AI_PROVIDER` dans `backend/.env`. Trois modes.

### Option A — Ollama (local, 100 % gratuit, recommandé)

1. Installer Ollama : https://ollama.com (Mac / Linux / Windows, 1 commande)
2. Télécharger un modèle (choisir selon ta RAM) :
   ```bash
   ollama pull qwen2.5:7b       # défaut — excellent FR/EN, ~8 GB RAM
   ollama pull llama3.1:8b      # alternative solide
   ollama pull mistral-nemo:12b # qualité supérieure, ~16 GB RAM
   ollama pull llama3.2:3b      # minimal, ~4 GB RAM, plus rapide
   ```
3. Dans `.env` :
   ```
   AI_PROVIDER=ollama
   OLLAMA_MODEL=qwen2.5:7b
   ```
Aucune clé API, aucune limite de requêtes, aucune donnée envoyée dehors.
Pour la génération de tweets comme pour la classification de DMs.

### Option B — Cloud gratuit (OpenAI-compatible)

Si ton PC ne peut pas héberger un LLM, plusieurs providers offrent un tier
gratuit généreux — AutomateFLC est compatible dès la case "OpenAI" car
presque tous exposent la même API.

| Provider   | Limite gratuite            | `OPENAI_BASE_URL`                     | Modèles recommandés                                    |
|------------|----------------------------|---------------------------------------|--------------------------------------------------------|
| Groq       | 30 req/min, rapide         | `https://api.groq.com/openai/v1`      | `llama-3.3-70b-versatile`                              |
| OpenRouter | Modèles `*:free`           | `https://openrouter.ai/api/v1`        | `meta-llama/llama-3.3-70b-instruct:free`               |
| Together   | Modèles `*-Free`           | `https://api.together.xyz/v1`         | `meta-llama/Llama-3.3-70B-Instruct-Turbo-Free`         |
| LM Studio  | Illimité (local)           | `http://localhost:1234/v1`            | selon modèle chargé                                    |

Config :
```
AI_PROVIDER=openai
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_API_KEY=gsk_xxx
OPENAI_MODEL=llama-3.3-70b-versatile
```

### Option C — Anthropic

Toujours supporté (payant). `AI_PROVIDER=anthropic` + `ANTHROPIC_API_KEY`.

## Roadmap

- [x] Twitter/X : publication simple, thread, planification, media
- [ ] YouTube : upload via API officielle (OAuth)
- [ ] Instagram : Graph API (Business) + fallback browser
- [ ] TikTok : Content Posting API + fallback
- [ ] Génération d'affiches (Claude + DALL-E / SDXL)
- [ ] Génération de vidéos (scripts → TTS → ffmpeg)
- [ ] Analytics cross-plateformes

## Déployer sur un serveur (VPS)

L'app tourne 24/7 sans ta machine. Tout est dockerisé : API, worker, frontend,
Postgres, Redis, Ollama, reverse proxy HTTPS.

### VPS recommandés (pas cher, suffisant)

| Provider     | Config             | Prix      | Idéal pour              |
|-------------|--------------------|-----------|-----------------------|
| Hetzner     | CX22 (4 GB RAM)   | ~4€/mois  | Sans Ollama (Groq)    |
| Hetzner     | CX32 (8 GB RAM)   | ~7€/mois  | Avec Ollama qwen2.5:7b |
| Contabo     | VPS S (8 GB RAM)   | ~6€/mois  | Avec Ollama            |
| Oracle Free | ARM 4 cœurs 24 GB  | **Gratuit** | Parfait pour tout   |

### Déploiement en 4 commandes

```bash
# Sur le serveur (Ubuntu 22+)
git clone <ton-repo> && cd AutomateFLC

# Si Docker n'est pas installé :
curl -fsSL https://get.docker.com | sh

# Déployer
bash deploy.sh

# C'est tout. Frontend sur :3000, HTTPS auto via Caddy si tu configures un domaine.
```

### Config minimale sans Ollama (VPS 4 GB)

Si ton VPS n'a que 4 GB de RAM, utilise Groq (gratuit) au lieu d'Ollama :

```bash
# Dans .env
AI_PROVIDER=openai
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_API_KEY=gsk_...
OPENAI_MODEL=llama-3.3-70b-versatile
```

Et commente le service `ollama` + `ollama-init` dans `docker-compose.prod.yml`.

### HTTPS avec domaine

1. Pointe un DNS A vers l'IP du serveur
2. Dans `.env` : `DOMAIN=mondomaine.com` et `CORS_ORIGIN=https://mondomaine.com`
3. `docker compose -f docker-compose.prod.yml restart caddy`
4. Caddy gère le certificat Let's Encrypt automatiquement

## Sécurité

- Mots de passe : Argon2id
- Sessions sociales : AES-256-GCM, clé dérivée de `ENCRYPTION_KEY`
- Auth API : JWT courts + refresh
- Rate limiting Fastify
- **Ne commit jamais `.env`**
