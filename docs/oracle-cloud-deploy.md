# Déployer AutomateFLC sur Oracle Cloud Free Tier (gratuit à vie)

## Pourquoi Oracle Free Tier

| Ressource         | Ce que tu as gratuitement   | Ce dont l'app a besoin |
|-------------------|-----------------------------|----------------------|
| CPU               | 4 cœurs ARM (Ampere A1)    | ~1-2 cœurs           |
| RAM               | **24 GB**                   | ~6 GB                |
| Stockage          | 200 GB                     | ~20 GB               |
| Bande passante    | 10 TB/mois                 | ~rien                |
| Durée             | **Pour toujours**          | -                    |

C'est le meilleur plan gratuit du marché. Largement overkill pour AutomateFLC +
Ollama.

---

## Étape 1 : Créer le compte Oracle (5 min)

1. Va sur **https://cloud.oracle.com/free**
2. Clique **Start for free**
3. Remplis le formulaire (email, nom, pays)
4. **Carte bancaire requise** mais **jamais débitée** (vérification uniquement)
5. Choisis la **region** la plus proche de toi :
   - France → `eu-paris-1` ou `eu-marseille-1`
   - Canada → `ca-toronto-1`
6. Attends la validation (généralement instantanée)

---

## Étape 2 : Créer la VM (5 min)

1. Dashboard Oracle → **Compute → Instances → Create Instance**

2. **Name** : `automateflc`

3. **Image** : clique **Change image** →
   - Sélectionne **Canonical Ubuntu 22.04** (ou 24.04)
   - Architecture : **Aarch64** (ARM)

4. **Shape** : clique **Change shape** →
   - **Ampere** → **VM.Standard.A1.Flex**
   - **OCPUs** : `4`
   - **Memory** : `24` GB

5. **Networking** : laisse par défaut (VCN auto-créé)

6. **SSH Key** : 
   - Si tu as déjà une clé SSH : **Upload public key** → colle ta clé
   - Sinon : **Generate a key pair** → **télécharge la clé privée** (garde-la !)

7. Clique **Create**

8. Attends ~1 min que le status passe à **Running**

9. **Copie l'adresse IP publique** affichée

---

## Étape 3 : Ouvrir les ports (2 min)

1. Sur la page de l'instance → **Virtual Cloud Network** (lien bleu)
2. Clique sur le **subnet** (public)
3. Clique sur la **Security List** (Default)
4. **Add Ingress Rules** → ajoute ces règles :

| Source CIDR   | Protocol | Dest Port | Description      |
|---------------|----------|-----------|------------------|
| 0.0.0.0/0     | TCP      | 80        | HTTP             |
| 0.0.0.0/0     | TCP      | 443       | HTTPS            |

(Le port 22 SSH est déjà ouvert par défaut.)

---

## Étape 4 : Se connecter et déployer (5 min)

```bash
# Connecte-toi en SSH (remplace IP et chemin de clé)
ssh -i ~/ta-cle-privee.key ubuntu@IP_DU_SERVEUR

# Lance le script de setup (copie-colle tout d'un coup)
curl -fsSL https://raw.githubusercontent.com/isuka-san/AutomateFLC/claude/twitter-automation-saas-ibhhy/server-init.sh | bash
```

Ou manuellement :

```bash
# 1. Installer Docker
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker

# 2. Ouvrir les ports dans le firewall Ubuntu (Oracle en a un en plus)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

# 3. Cloner le repo
git clone https://github.com/isuka-san/AutomateFLC.git
cd AutomateFLC

# 4. Déployer
bash deploy.sh

# Le script va :
#   - Générer les secrets (.env)
#   - Builder les images Docker
#   - Démarrer Postgres, Redis, Ollama, API, Worker, Frontend
#   - Télécharger le modèle IA (qwen2.5:7b, ~5 min la 1ère fois)
```

---

## Étape 5 : Accéder à l'app

- **Sans domaine** : `http://IP_DU_SERVEUR` (port 80 via Caddy)
- **Avec domaine** :
  1. Chez ton registrar DNS, ajoute un **A record** : `mondomaine.com → IP_DU_SERVEUR`
  2. Sur le serveur :
     ```bash
     cd AutomateFLC
     nano .env
     # Change DOMAIN=mondomaine.com et CORS_ORIGIN=https://mondomaine.com
     docker compose -f docker-compose.prod.yml restart caddy
     ```
  3. Caddy génère le certificat HTTPS automatiquement (Let's Encrypt)
  4. Accède via `https://mondomaine.com`

---

## Commandes utiles

```bash
# Voir les logs en temps réel
docker compose -f docker-compose.prod.yml logs -f

# Logs d'un service spécifique
docker compose -f docker-compose.prod.yml logs -f worker
docker compose -f docker-compose.prod.yml logs -f api

# Redémarrer un service
docker compose -f docker-compose.prod.yml restart worker

# Stopper tout
docker compose -f docker-compose.prod.yml down

# Relancer tout
docker compose -f docker-compose.prod.yml up -d

# Mettre à jour (après un git pull)
git pull
docker compose -f docker-compose.prod.yml up -d --build

# Voir l'utilisation des ressources
docker stats
```

---

## FAQ

**Q: Ça va vraiment rester gratuit ?**
Oui. Oracle Free Tier = Always Free. Tant que tu utilises des ressources
"Always Free eligible" (VM A1, 200 GB storage), tu ne seras jamais facturé.
Le seul risque : si tu upgrades manuellement vers des ressources payantes.

**Q: Et si Oracle supprime le Free Tier ?**
Ils préviennent 30 jours avant. Tu migres vers Hetzner (~7€/mois) en 10 min
avec le même `docker compose` — rien à changer côté code.

**Q: Combien de comptes X je peux gérer ?**
Avec 24 GB de RAM : facilement 10-20 comptes. Le bottleneck est Playwright
(1 browser par publication) mais le worker traite séquentiellement, donc pas
de problème de RAM.

**Q: Le modèle Ollama 7B c'est assez ?**
Pour des tweets et de la classification DM, c'est largement suffisant.
Si tu veux mieux, tu as 24 GB de RAM — tu peux monter à `qwen2.5:14b`
voire `qwen2.5:32b` (qui utilise ~20 GB).
