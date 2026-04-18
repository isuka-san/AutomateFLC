#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────
# AutomateFLC — Setup serveur complet (Oracle Cloud / tout VPS Ubuntu)
# Usage : curl -fsSL <url>/server-init.sh | bash
# ──────────────────────────────────────────────────────────────────
set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'
log()  { echo -e "${GREEN}[✓]${NC} $*"; }
warn() { echo -e "${YELLOW}[!]${NC} $*"; }
step() { echo -e "\n${CYAN}── $* ──${NC}"; }

echo ""
echo "═══════════════════════════════════════════════"
echo "  AutomateFLC — Initialisation serveur"
echo "═══════════════════════════════════════════════"
echo ""

# ── 1. Docker ────────────────────────────────────────────────────
step "1/5 Docker"
if command -v docker &>/dev/null; then
  log "Docker déjà installé : $(docker --version)"
else
  curl -fsSL https://get.docker.com | sh
  sudo usermod -aG docker "${USER}" 2>/dev/null || true
  log "Docker installé."
fi

# Ensure docker compose plugin
if ! docker compose version &>/dev/null; then
  sudo apt-get update -qq && sudo apt-get install -y -qq docker-compose-plugin
fi
log "Docker Compose : $(docker compose version --short)"

# ── 2. Firewall (Oracle / iptables) ─────────────────────────────
step "2/5 Firewall"
if command -v iptables &>/dev/null; then
  sudo iptables -I INPUT -m state --state NEW -p tcp --dport 80 -j ACCEPT 2>/dev/null || true
  sudo iptables -I INPUT -m state --state NEW -p tcp --dport 443 -j ACCEPT 2>/dev/null || true
  if command -v netfilter-persistent &>/dev/null; then
    sudo netfilter-persistent save 2>/dev/null || true
  fi
  log "Ports 80 et 443 ouverts."
else
  log "iptables non trouvé, skip."
fi

# ── 3. Clone ─────────────────────────────────────────────────────
step "3/5 Cloner le projet"
REPO_DIR="$HOME/AutomateFLC"
if [ -d "$REPO_DIR" ]; then
  cd "$REPO_DIR"
  git pull --ff-only 2>/dev/null || true
  log "Repo mis à jour."
else
  git clone https://github.com/isuka-san/AutomateFLC.git "$REPO_DIR"
  cd "$REPO_DIR"
  log "Repo cloné."
fi

# ── 4. .env ──────────────────────────────────────────────────────
step "4/5 Configuration"
if [ ! -f .env ]; then
  cp .env.production.example .env

  JWT=$(openssl rand -hex 32)
  ENC=$(openssl rand -hex 32)
  PG_PASS=$(openssl rand -hex 16)

  sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$JWT/" .env
  sed -i "s/^ENCRYPTION_KEY=.*/ENCRYPTION_KEY=$ENC/" .env
  sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$PG_PASS/" .env

  # Detect public IP for CORS
  PUBLIC_IP=$(curl -sf https://ifconfig.me || curl -sf https://api.ipify.org || echo "localhost")
  sed -i "s|^CORS_ORIGIN=.*|CORS_ORIGIN=http://$PUBLIC_IP|" .env
  sed -i "s|^DOMAIN=.*|DOMAIN=$PUBLIC_IP|" .env

  log ".env créé avec secrets et IP=$PUBLIC_IP"
  warn "Pour un domaine HTTPS, édite .env plus tard."
else
  log ".env existant."
fi

# ── 5. Build & Deploy ────────────────────────────────────────────
step "5/5 Build et démarrage"
log "Build des images Docker (patience, ~3-5 min la première fois)..."
docker compose -f docker-compose.prod.yml build --quiet 2>/dev/null || \
  docker compose -f docker-compose.prod.yml build

log "Démarrage des services..."
docker compose -f docker-compose.prod.yml up -d

# Wait for API
log "Attente de l'API..."
for i in $(seq 1 90); do
  if curl -sf http://localhost:4000/health > /dev/null 2>&1; then
    log "API opérationnelle !"
    break
  fi
  sleep 2
  if [ "$i" = "90" ]; then warn "API lente, vérifie: docker compose -f docker-compose.prod.yml logs api"; fi
done

# Check Ollama is pulling
log "Ollama télécharge le modèle qwen2.5:7b en fond (~5 min)..."

PUBLIC_IP=$(curl -sf https://ifconfig.me || curl -sf https://api.ipify.org || echo "IP_DU_SERVEUR")

echo ""
echo "═══════════════════════════════════════════════════════════"
echo -e "  ${GREEN}AutomateFLC est en ligne !${NC}"
echo "═══════════════════════════════════════════════════════════"
echo ""
echo "  App     → http://$PUBLIC_IP"
echo "  API     → http://$PUBLIC_IP:4000/health"
echo ""
echo "  Prochaines étapes :"
echo "    1. Ouvre http://$PUBLIC_IP dans ton navigateur"
echo "    2. Crée ton compte"
echo "    3. Connecte ton compte X (cookies via Cookie Editor)"
echo "    4. Compose ou génère des tweets"
echo ""
echo "  Pour un domaine HTTPS :"
echo "    nano ~/AutomateFLC/.env"
echo "    # DOMAIN=tondomaine.com"
echo "    # CORS_ORIGIN=https://tondomaine.com"
echo "    docker compose -f docker-compose.prod.yml restart caddy"
echo ""
echo "  Commandes utiles :"
echo "    cd ~/AutomateFLC"
echo "    docker compose -f docker-compose.prod.yml logs -f"
echo "    docker compose -f docker-compose.prod.yml restart worker"
echo "    docker stats"
echo ""
