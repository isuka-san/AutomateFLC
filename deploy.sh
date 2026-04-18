#!/usr/bin/env bash
set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[✓]${NC} $*"; }
warn() { echo -e "${YELLOW}[!]${NC} $*"; }

cd "$(dirname "$0")"

echo ""
echo "═══════════════════════════════════════════"
echo "  AutomateFLC — Déploiement production"
echo "═══════════════════════════════════════════"
echo ""

# ── .env ─────────────────────────────────────────────────────────────
if [ ! -f .env ]; then
  cp .env.production.example .env
  JWT=$(openssl rand -hex 32)
  ENC=$(openssl rand -hex 32)
  PG_PASS=$(openssl rand -hex 16)
  sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$JWT/" .env
  sed -i "s/^ENCRYPTION_KEY=.*/ENCRYPTION_KEY=$ENC/" .env
  sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$PG_PASS/" .env
  log ".env créé avec secrets générés."
  warn "Édite .env pour configurer DOMAIN et CORS_ORIGIN"
  echo ""
  cat .env
  echo ""
  read -p "Appuie sur Entrée quand .env est prêt..."
else
  log ".env existant."
fi

# ── Build & Start ────────────────────────────────────────────────────
log "Build des images Docker..."
docker compose -f docker-compose.prod.yml build

log "Démarrage des services..."
docker compose -f docker-compose.prod.yml up -d

echo ""
log "Attente du health check API..."
for i in $(seq 1 60); do
  if curl -sf http://localhost:4000/health > /dev/null 2>&1; then
    log "API opérationnelle."
    break
  fi
  sleep 2
  if [ "$i" = "60" ]; then warn "API lente au démarrage, vérifie les logs."; fi
done

echo ""
log "Attente du pull Ollama (peut prendre quelques minutes la première fois)..."
docker compose -f docker-compose.prod.yml logs -f ollama-init 2>&1 | head -5 &
sleep 5
kill %1 2>/dev/null || true

echo ""
echo "═══════════════════════════════════════════"
echo -e "  ${GREEN}Déploiement terminé !${NC}"
echo "═══════════════════════════════════════════"
echo ""
echo "  Frontend : http://localhost:3000"
echo "  API      : http://localhost:4000/health"
echo ""
echo "  Avec Caddy (HTTPS auto) :"
echo "    1. Pointe ton domaine DNS vers ce serveur"
echo "    2. Mets DOMAIN=ton-domaine.com dans .env"
echo "    3. docker compose -f docker-compose.prod.yml restart caddy"
echo ""
echo "  Commandes utiles :"
echo "    docker compose -f docker-compose.prod.yml logs -f       # Logs"
echo "    docker compose -f docker-compose.prod.yml restart worker # Restart worker"
echo "    docker compose -f docker-compose.prod.yml down           # Stopper"
echo ""
