#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────
# AutomateFLC — Setup pour GCP e2-micro (1 GB RAM) + Groq
# ──────────────────────────────────────────────────────────────────
set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
RED='\033[0;31m'
NC='\033[0m'
log()  { echo -e "${GREEN}[✓]${NC} $*"; }
warn() { echo -e "${YELLOW}[!]${NC} $*"; }
err()  { echo -e "${RED}[✗]${NC} $*"; }
step() { echo -e "\n${CYAN}── $* ──${NC}"; }

echo ""
echo "═══════════════════════════════════════════════"
echo "  AutomateFLC — Setup GCP Free Tier (e2-micro)"
echo "═══════════════════════════════════════════════"
echo ""

# ── 0. Swap (critique pour 1 GB de RAM) ──────────────────────────
step "1/6 Ajout du swap (2 GB)"
if [ -f /swapfile ]; then
  log "Swap déjà configuré."
else
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab > /dev/null
  log "2 GB de swap activés."
fi

# Tuning : swappiness bas (préfère la RAM mais utilise swap au besoin)
echo 'vm.swappiness=20' | sudo tee /etc/sysctl.d/99-swap.conf > /dev/null
sudo sysctl -p /etc/sysctl.d/99-swap.conf > /dev/null

# ── 1. Docker ────────────────────────────────────────────────────
step "2/6 Docker"
if command -v docker &>/dev/null; then
  log "Docker déjà installé : $(docker --version)"
else
  curl -fsSL https://get.docker.com | sh
  sudo usermod -aG docker "${USER}" 2>/dev/null || true
  log "Docker installé."
fi

if ! docker compose version &>/dev/null; then
  sudo apt-get update -qq && sudo apt-get install -y -qq docker-compose-plugin
fi
log "Docker Compose : $(docker compose version --short)"

# ── 2. Firewall (GCP est permissif par défaut, on s'assure quand même) ──
step "3/6 Firewall"
sudo iptables -I INPUT -m state --state NEW -p tcp --dport 80 -j ACCEPT 2>/dev/null || true
sudo iptables -I INPUT -m state --state NEW -p tcp --dport 443 -j ACCEPT 2>/dev/null || true
log "Ports 80/443 ouverts."

# ── 3. Clone ─────────────────────────────────────────────────────
step "4/6 Clone du projet"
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

# ── 4. .env avec clé Groq ────────────────────────────────────────
step "5/6 Configuration"
if [ ! -f .env ]; then
  cp .env.free.example .env

  JWT=$(openssl rand -hex 32)
  ENC=$(openssl rand -hex 32)
  PG_PASS=$(openssl rand -hex 16)
  sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$JWT/" .env
  sed -i "s/^ENCRYPTION_KEY=.*/ENCRYPTION_KEY=$ENC/" .env
  sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$PG_PASS/" .env

  PUBLIC_IP=$(curl -sf https://ifconfig.me || curl -sf https://api.ipify.org || echo "localhost")
  sed -i "s|^CORS_ORIGIN=.*|CORS_ORIGIN=http://$PUBLIC_IP|" .env
  sed -i "s|^DOMAIN=.*|DOMAIN=$PUBLIC_IP|" .env

  log "Secrets générés. IP publique détectée : $PUBLIC_IP"

  # Demande la clé Groq
  echo ""
  echo "─────────────────────────────────────────────────────"
  echo "  CLÉ GROQ REQUISE (gratuite)"
  echo "─────────────────────────────────────────────────────"
  echo "  1. Va sur : https://console.groq.com/keys"
  echo "  2. Connecte-toi (Google ou GitHub)"
  echo "  3. Clique 'Create API Key' → copie-la"
  echo ""
  read -rp "Colle ta clé Groq (gsk_...): " GROQ_KEY
  if [ -n "$GROQ_KEY" ]; then
    sed -i "s|^OPENAI_API_KEY=.*|OPENAI_API_KEY=$GROQ_KEY|" .env
    log "Clé Groq configurée."
  else
    warn "Pas de clé fournie. Ajoute-la dans .env avant de lancer."
  fi
else
  log ".env existant."
fi

# ── 5. Build & Deploy ────────────────────────────────────────────
step "6/6 Build et démarrage"
log "Build des images Docker (~3-5 min la première fois)..."
docker compose -f docker-compose.free.yml build 2>&1 | tail -20

log "Démarrage des services..."
docker compose -f docker-compose.free.yml up -d

# Wait for API
log "Attente de l'API (~30s)..."
for i in $(seq 1 60); do
  if curl -sf http://localhost:4000/health > /dev/null 2>&1; then
    log "API opérationnelle !"
    break
  fi
  sleep 2
  if [ "$i" = "60" ]; then warn "API lente, vérifie: docker compose -f docker-compose.free.yml logs api"; fi
done

PUBLIC_IP=$(curl -sf https://ifconfig.me || curl -sf https://api.ipify.org || echo "IP_DU_SERVEUR")

echo ""
echo "═══════════════════════════════════════════════════════════"
echo -e "  ${GREEN}AutomateFLC est en ligne sur GCP Free Tier !${NC}"
echo "═══════════════════════════════════════════════════════════"
echo ""
echo "  App     → http://$PUBLIC_IP"
echo "  API     → http://$PUBLIC_IP/api/health"
echo ""
echo "  Infos ressources :"
docker stats --no-stream --format "  {{.Name}}: {{.MemUsage}}" 2>/dev/null | head -10 || true
echo ""
echo "  Pour un domaine HTTPS :"
echo "    nano ~/AutomateFLC/.env"
echo "    # Modifier DOMAIN=tondomaine.com"
echo "    # Modifier CORS_ORIGIN=https://tondomaine.com"
echo "    docker compose -f docker-compose.free.yml restart caddy"
echo ""
echo "  Commandes utiles :"
echo "    docker compose -f docker-compose.free.yml logs -f"
echo "    docker compose -f docker-compose.free.yml restart worker"
echo "    free -h   # voir RAM + swap"
echo ""
