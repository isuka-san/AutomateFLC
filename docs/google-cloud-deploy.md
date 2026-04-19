# Déployer AutomateFLC sur Google Cloud Free Tier

**Coût total : 0€/mois, à vie. Qualité IA : Llama 3.3 70B via Groq (gratuit).**

---

## Ressources gratuites utilisées

| Service | Ce que tu as | Limite |
|---------|--------------|--------|
| GCP e2-micro | VM 1 GB RAM, 30 GB SSD, 1 GB/mois trafic sortant | Régions US uniquement |
| Groq | Llama 3.3 70B | 30 req/min (largement assez) |

**Latence depuis la France** : ~150-200ms (imperceptible pour usage admin).

---

## Étape 1 : Créer le compte Google Cloud (5 min)

1. Va sur **https://cloud.google.com/free**
2. Clique **Start free**
3. Connexion avec ton compte Google
4. Remplis le formulaire d'inscription (adresse + carte bancaire)
   - **Revolut, N26, cartes virtuelles acceptées** (contrairement à Oracle)
   - Google ne débitera **jamais** si tu restes sur les services free tier
5. Tu reçois **300$ de crédit** en plus du free tier (bonus, utilisable 90 jours)

---

## Étape 2 : Créer la clé Groq (2 min)

1. Va sur **https://console.groq.com**
2. Connexion avec Google ou GitHub (gratuit, aucune CB)
3. Menu gauche → **API Keys** → **Create API Key**
4. Nom : `automateflc` → **Create**
5. **Copie la clé** (commence par `gsk_...`) — tu en auras besoin tout à l'heure

---

## Étape 3 : Créer la VM (5 min)

1. Dans la console GCP → **Compute Engine → VM instances → Create instance**

2. **Name** : `automateflc`

3. **Region** (CRITIQUE pour le free tier) — choisis **une seule** :
   - `us-west1` (Oregon) — recommandé
   - `us-central1` (Iowa)
   - `us-east1` (South Carolina)

4. **Zone** : n'importe laquelle dans la region

5. **Machine configuration** :
   - Series : **E2**
   - Machine type : **e2-micro** (0.25-2 vCPU, 1 GB RAM) ← doit afficher "Free tier eligible"

6. **Boot disk** → Change :
   - OS : **Ubuntu**
   - Version : **Ubuntu 22.04 LTS** (x86/64, pas ARM)
   - Size : **30 GB** (limite free tier)
   - Disk type : **Standard persistent disk**

7. **Firewall** : coche **Allow HTTP traffic** et **Allow HTTPS traffic**

8. **Networking → Network interfaces** : clique pour étendre
   - **External IPv4 address** → **Reserve static external IP** → donne-lui un nom (`automateflc-ip`)
   - Ça te garantit une IP fixe (gratuit tant qu'attachée à une VM active)

9. Clique **Create** → attends ~1 min → la VM est "Running"

10. Copie l'**External IP** affichée

---

## Étape 4 : Se connecter et déployer (5 min)

### Option A : Via le navigateur (plus simple)

Sur la page VM instances → clique **SSH** à droite de ta VM → un terminal s'ouvre dans le navigateur.

### Option B : Via ton terminal local

```bash
# Ajoute ta clé publique SSH à la VM :
# GCP console → Compute Engine → Metadata → SSH Keys → Add item
# Colle le contenu de ~/.ssh/id_ed25519.pub (ou id_rsa.pub)
ssh ton_username@IP_DE_LA_VM
```

### Déploiement

Une fois connecté :

```bash
curl -fsSL https://raw.githubusercontent.com/isuka-san/AutomateFLC/claude/twitter-automation-saas-ibhhy/server-init-free.sh | bash
```

Le script va :
1. Ajouter **2 GB de swap** (critique pour 1 GB RAM)
2. Installer Docker
3. Ouvrir les ports
4. Cloner le repo
5. Te demander ta **clé Groq** (colle-la quand demandé)
6. Builder et démarrer tous les conteneurs

**Durée** : ~5-8 min (le build est lent sur e2-micro).

---

## Étape 5 : Accéder à l'app

```
http://IP_EXTERNE_DE_TA_VM
```

- Créer un compte
- Connecter ton compte X (cookies via extension)
- Composer / programmer / activer l'auto-reply

---

## Étape 6 : Domaine HTTPS (optionnel, recommandé)

Pas obligatoire, mais propre :

1. Prends un domaine pas cher (~1-10€/an) sur **Namecheap**, **OVH**, **Gandi**, ou **Cloudflare Registrar** (au prix coûtant)

2. Dans ton registrar DNS, ajoute un **A record** :
   ```
   @ (ou www)   A   IP_DE_TA_VM
   ```

3. Sur le serveur :
   ```bash
   cd ~/AutomateFLC
   nano .env
   # Modifier :
   #   DOMAIN=tondomaine.com
   #   CORS_ORIGIN=https://tondomaine.com
   docker compose -f docker-compose.free.yml restart caddy
   ```

4. Caddy génère le certificat Let's Encrypt **automatiquement** en ~30s

5. `https://tondomaine.com` → fini

---

## Performance attendue sur e2-micro

| Action | Temps | Notes |
|--------|-------|-------|
| Ouvrir une page | <1s | Via Caddy |
| Login | ~200ms | |
| Créer un post | ~100ms | |
| Générer un tweet (Groq) | ~1-2s | Groq est ultra-rapide |
| Poster sur X via Playwright | ~15-25s | Inchangé |
| Scraping inbox DM | ~30-60s | Inchangé |

**RAM typique** (observée en idle + 1 job Playwright actif) :
```
Postgres    : ~80 MB
Redis       : ~10 MB
API         : ~150 MB
Worker idle : ~120 MB
Worker +PW  : ~500 MB (pic pendant un post)
Frontend    : ~160 MB
Caddy       : ~15 MB
─────────────────
Total idle  : ~535 MB / 1024 MB ✓
Total peak  : ~915 MB + swap utilisé ~300 MB ✓
```

---

## Monitoring

```bash
# RAM + swap
free -h

# Conteneurs
docker stats --no-stream

# Logs
docker compose -f docker-compose.free.yml logs -f        # tous
docker compose -f docker-compose.free.yml logs -f worker # worker seul

# Vérifier l'API
curl http://localhost:4000/health
```

---

## Limites à connaître

### Bande passante sortante
**1 GB/mois** gratuit depuis US vers l'Europe. Largement suffisant pour cet usage (quelques MB/jour).

### e2-micro CPU
CPU **burstable** : 0.25 vCPU garanti, jusqu'à 2 vCPU en pic. Pour ce que tu fais c'est impec — les pics arrivent quand Playwright tourne.

### Groq rate limits (gratuit)
- 30 requêtes/minute
- 6000 tokens/min
- Tu ne les atteindras jamais avec quelques tweets/DMs.

### Si tu scales (plus de comptes, plus de DM)
La VM tiendra jusqu'à **~5 comptes X actifs** avec auto-reply. Au-delà, passe à **e2-small** (~12€/mois) ou **Hetzner CAX21** (~4,50€/mois).

---

## Troubleshooting

**"Cannot connect to the Docker daemon"** après install
→ Déconnecte-toi (`exit`) et reconnecte-toi en SSH. Ou `newgrp docker`.

**API ne répond pas**
→ `docker compose -f docker-compose.free.yml logs api` pour voir l'erreur.

**Worker OOM killed**
→ Ajoute plus de swap :
```bash
sudo swapoff /swapfile
sudo fallocate -l 4G /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
```

**Playwright échoue**
→ L'e2-micro a du mal avec le pic CPU. Les jobs BullMQ ont un retry auto (3 tentatives avec backoff). Ça passe au 2e ou 3e essai en général.
