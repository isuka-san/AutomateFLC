#!/usr/bin/env bash
set -euo pipefail

CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log()  { echo -e "${GREEN}[✓]${NC} $*"; }
warn() { echo -e "${YELLOW}[!]${NC} $*"; }
err()  { echo -e "${RED}[✗]${NC} $*"; }
step() { echo -e "\n${CYAN}── $* ──${NC}"; }

# ──────────────────────────────────────────────────────────────────────────────
step "1/7  Vérification des prérequis"
# ──────────────────────────────────────────────────────────────────────────────

command -v node >/dev/null 2>&1  || { err "Node.js requis (v18+). https://nodejs.org"; exit 1; }
command -v npm >/dev/null 2>&1   || { err "npm requis."; exit 1; }
command -v docker >/dev/null 2>&1 || { err "Docker requis. https://docs.docker.com/get-docker/"; exit 1; }

NODE_V=$(node -v | sed 's/v//')
log "Node $(node -v)  npm $(npm -v)  Docker $(docker --version | awk '{print $3}')"

# ──────────────────────────────────────────────────────────────────────────────
step "2/7  Docker Compose (Postgres + Redis)"
# ──────────────────────────────────────────────────────────────────────────────

cd "$(dirname "$0")"

if docker compose ps --quiet 2>/dev/null | head -1 | grep -q .; then
  log "Containers déjà running."
else
  docker compose up -d
  log "Containers démarrés."
fi

# Wait for Postgres ready
echo -n "Attente Postgres... "
for i in $(seq 1 30); do
  if docker compose exec -T postgres pg_isready -U automateflc -q 2>/dev/null; then
    echo "OK"; break
  fi
  sleep 1
  if [ "$i" = "30" ]; then err "Postgres ne répond pas."; exit 1; fi
done

# Wait for Redis ready
echo -n "Attente Redis... "
for i in $(seq 1 30); do
  if docker compose exec -T redis redis-cli ping 2>/dev/null | grep -q PONG; then
    echo "OK"; break
  fi
  sleep 1
  if [ "$i" = "30" ]; then err "Redis ne répond pas."; exit 1; fi
done

# ──────────────────────────────────────────────────────────────────────────────
step "3/7  Backend — dépendances"
# ──────────────────────────────────────────────────────────────────────────────

cd backend
if [ -d node_modules ]; then
  log "node_modules présent, skip npm install."
else
  npm install
  log "Backend deps installées."
fi

# ──────────────────────────────────────────────────────────────────────────────
step "4/7  Backend — .env"
# ──────────────────────────────────────────────────────────────────────────────

if [ ! -f .env ]; then
  cp .env.example .env
  # Génère des secrets aléatoires
  JWT=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  ENC=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  sed -i "s/change-me-to-a-long-random-string/$JWT/" .env
  sed -i "s/change-me-to-a-long-random-string-at-least-32-chars/$ENC/" .env
  log ".env créé avec secrets générés."
else
  log ".env existe déjà."
fi

# ──────────────────────────────────────────────────────────────────────────────
step "5/7  Backend — migration Prisma + Playwright"
# ──────────────────────────────────────────────────────────────────────────────

npx prisma migrate dev --name init --skip-generate 2>/dev/null || npx prisma migrate deploy
npx prisma generate
log "Base de données migrée."

if npx playwright install --dry-run chromium 2>/dev/null | grep -q "already"; then
  log "Chromium déjà installé."
else
  npx playwright install chromium --with-deps 2>/dev/null || npx playwright install chromium
  log "Playwright Chromium installé."
fi

cd ..

# ──────────────────────────────────────────────────────────────────────────────
step "6/7  Frontend — dépendances + .env"
# ──────────────────────────────────────────────────────────────────────────────

cd frontend
if [ -d node_modules ]; then
  log "node_modules présent, skip npm install."
else
  npm install
  log "Frontend deps installées."
fi

if [ ! -f .env.local ]; then
  cp .env.example .env.local
  log ".env.local créé."
else
  log ".env.local existe déjà."
fi
cd ..

# ──────────────────────────────────────────────────────────────────────────────
step "7/7  Ollama (IA locale gratuite)"
# ──────────────────────────────────────────────────────────────────────────────

if command -v ollama >/dev/null 2>&1; then
  log "Ollama détecté."
  if ollama list 2>/dev/null | grep -q "qwen2.5:7b"; then
    log "Modèle qwen2.5:7b déjà téléchargé."
  else
    warn "Téléchargement du modèle qwen2.5:7b (~4.7 GB)..."
    ollama pull qwen2.5:7b && log "Modèle prêt." || warn "Échec pull. Fais: ollama pull qwen2.5:7b"
  fi
else
  warn "Ollama non installé. Pour l'IA locale :"
  echo "  curl -fsSL https://ollama.com/install.sh | sh"
  echo "  ollama pull qwen2.5:7b"
  echo ""
  warn "Alternative gratuite sans install : dans backend/.env, change :"
  echo "  AI_PROVIDER=openai"
  echo "  OPENAI_BASE_URL=https://api.groq.com/openai/v1"
  echo "  OPENAI_API_KEY=gsk_...  (gratuit sur console.groq.com)"
  echo "  OPENAI_MODEL=llama-3.3-70b-versatile"
fi

# ──────────────────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}  AutomateFLC — Setup terminé !${NC}"
echo -e "${GREEN}════════════════════════════════════════════════════════════${NC}"
echo ""
echo "  Lancer le projet (3 terminaux) :"
echo ""
echo "    Terminal 1 — API :"
echo "      cd backend && npm run dev"
echo ""
echo "    Terminal 2 — Worker :"
echo "      cd backend && npm run worker"
echo ""
echo "    Terminal 3 — Frontend :"
echo "      cd frontend && npm run dev"
echo ""
echo "  Puis ouvre http://localhost:3000"
echo ""
echo "  Prochaines étapes :"
echo "    1. Crée un compte sur l'UI"
echo "    2. Connecte ton compte X (exporte tes cookies x.com avec Cookie Editor)"
echo "    3. Compose un tweet ou génère-en via l'IA"
echo ""
