.PHONY: setup up down dev worker frontend db-migrate db-studio logs

# Tout-en-un : premier lancement
setup:
	bash setup.sh

# Docker
up:
	docker compose up -d

down:
	docker compose down

# Base de données
db-migrate:
	cd backend && npx prisma migrate dev

db-studio:
	cd backend && npx prisma studio

# Dev — lancer les 4 services en parallèle (API + Worker + Frontend + Bot Telegram)
dev:
	@echo "Lance les 4 services en parallèle (Ctrl+C pour tout stopper)"
	@make -j4 _api _worker _front _bot

_api:
	cd backend && npm run dev

_worker:
	cd backend && npm run worker

_front:
	cd frontend && npm run dev

_bot:
	cd backend && npm run bot

# Lancer individuellement
api:
	cd backend && npm run dev

worker:
	cd backend && npm run worker

frontend:
	cd frontend && npm run dev

bot:
	cd backend && npm run bot

# Logs Docker
logs:
	docker compose logs -f

# Build prod
build:
	cd backend && npm run build
	cd frontend && npm run build
