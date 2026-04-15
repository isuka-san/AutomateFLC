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
- **IA intégrée** : génération de tweets / threads avec Claude (Anthropic)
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

## Roadmap

- [x] Twitter/X : publication simple, thread, planification, media
- [ ] YouTube : upload via API officielle (OAuth)
- [ ] Instagram : Graph API (Business) + fallback browser
- [ ] TikTok : Content Posting API + fallback
- [ ] Génération d'affiches (Claude + DALL-E / SDXL)
- [ ] Génération de vidéos (scripts → TTS → ffmpeg)
- [ ] Analytics cross-plateformes

## Sécurité

- Mots de passe : Argon2id
- Sessions sociales : AES-256-GCM, clé dérivée de `ENCRYPTION_KEY`
- Auth API : JWT courts + refresh
- Rate limiting Fastify
- **Ne commit jamais `.env`**
