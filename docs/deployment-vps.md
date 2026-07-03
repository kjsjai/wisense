# WiSense — VPS Deployment Guide (Ubuntu 24.04)

Production runs entirely in Docker Compose behind Nginx. Local development
never uses any of this — see local-dev-guide.md.

## 1. Topology

| Service | Image | Exposure | Purpose |
|---|---|---|---|
| nginx | nginx:stable-alpine | 80/443 public | TLS, static SPA, `/api` proxy, login rate-limit |
| web | Dockerfile.web (build-only) | none | builds the Vite bundle into the shared `web-dist` volume |
| api | Dockerfile.api (node:24-alpine) | internal :3000 | NestJS, `DATA_MODE=prisma QUEUE_MODE=bullmq AI_MODE=http` |
| worker | Dockerfile.worker | none | BullMQ consumer (reports, retention) |
| ai-svc | apps/ai-svc/Dockerfile (python:3.12-slim) | internal :8000 | FastAPI analytics (statsmodels / OR-Tools optional) |
| postgres | postgres:18 | internal | persistence, named volume `pg-data` |
| redis | redis:7-alpine | internal | BullMQ backing store |

Only Nginx publishes ports. PostgreSQL, Redis, and ai-svc are unreachable from
the internet by construction.

## 2. Server preparation

```bash
# as root on a fresh Ubuntu 24.04 VPS
adduser wisense && usermod -aG sudo,docker wisense
apt update && apt install -y docker.io docker-compose-v2 ufw fail2ban unattended-upgrades
ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable
```

## 3. Deploy

```bash
su - wisense
git clone <repo> wisense && cd wisense
cp .env.example .env
# Edit .env: set strong values for
#   POSTGRES_PASSWORD, DATABASE_URL, JWT_SECRET, JWT_REFRESH_SECRET, INGEST_API_KEY
# (config/env.ts refuses to boot in production with dev defaults)

docker compose build
docker compose up -d
docker compose ps          # postgres healthy -> api runs migrations -> up
```

The api container entrypoint runs `npx prisma migrate deploy` before starting,
so schema is always current on deploy. Redeploy = `git pull && docker compose
build && docker compose up -d`.

## 4. PostgreSQL via Prisma 7

- Schema: `apps/api/prisma/schema.prisma` (mirrors docs/data-model.md).
- `prisma generate` and dependency installation (`prisma`, `@prisma/client`,
  `bullmq`, `ioredis`) happen **inside Dockerfile.api** — never on dev
  machines and never via apps/api/package.json.
- Creating a migration (done on a dev machine against a throwaway container,
  or in CI): `npx prisma migrate dev --name <change>` with a temporary
  `DATABASE_URL`; commit the generated `prisma/migrations/` folder.
- `PrismaStore` implements the same `DataStore` interface as the local JSON
  store; the contract test suite runs against a Postgres service container in
  CI to guarantee parity.

## 5. Redis + BullMQ

- Queues: `reports` (concurrency 2, 3 attempts, exponential backoff) and
  `maintenance` (repeatable job for retention cleanup per
  `SystemConfig.eventRetentionDays`).
- The api container only **enqueues**; the worker container consumes using the
  same registered handlers (`ReportsService`), so job logic is written once.
- Job state mirrors to `Report.status` — the UI polls the API, never Redis.

## 6. Nginx & TLS

Config: `infra/nginx/wisense.conf` (mounted read-only). Routes: `/` → static
SPA with history-API fallback, `/assets/` immutable-cached, `/api/` → api:3000,
login endpoint rate-limited (10 r/m, burst 5). ai-svc has no route.

TLS:
```bash
docker run --rm -v certbot-certs:/etc/letsencrypt -p 80:80 certbot/certbot \
  certonly --standalone -d wisense.example.com
# then enable the 443 server block in wisense.conf and `docker compose restart nginx`
```
(Stop nginx during standalone issuance, or switch to the webroot method.)

## 7. Environment variable strategy

- One documented template: `.env.example` (repo root). The server keeps a
  filled-in `.env` next to docker-compose.yml; compose interpolates it.
- Mode selectors are hard-set in docker-compose.yml (`prisma`/`bullmq`/`http`,
  `SENSOR_SIM=off`) so a VPS cannot accidentally run in mock mode.
- Secrets live only in the server's `.env` (never committed); rotate
  JWT secrets on compromise — sessions re-authenticate naturally.
- `VITE_API_BASE_URL` is baked at web build time (compose build arg, `/api`).

## 8. Operations

| Task | Command |
|---|---|
| Logs | `docker compose logs -f api worker` |
| DB backup | `docker compose exec postgres pg_dump -U wisense wisense > backup_$(date +%F).sql` |
| Restore | `docker compose exec -T postgres psql -U wisense wisense < backup.sql` |
| First admin user | seed script (M4) or one-off `docker compose exec api node dist/tools/create-admin.js` (TODO) |
| Health | `GET /api/v1/analytics/summary` (authed) · ai-svc: `docker compose exec ai-svc wget -qO- localhost:8000/health` |

Backups: nightly `pg_dump` via cron + off-server copy. Redis needs no backup
(queue state is reconstructible; report status lives in Postgres).

## 9. Hardening checklist

- [ ] UFW: only 22/80/443 open; SSH key-only auth, root login disabled
- [ ] fail2ban active for sshd
- [ ] unattended-upgrades enabled
- [ ] `.env` permissions 600, owned by the deploy user
- [ ] TLS enabled and HTTP→HTTPS redirect on
- [ ] Demo/mock users NOT seeded; strong admin password set
- [ ] Postgres/Redis/ai-svc not in `ports:` (expose/internal only)
- [ ] Backups tested with a restore drill
