# WiSense Monitoring System

Privacy-preserving Wi-Fi based sensing and analytics: detects human presence and
activity from Wi-Fi signal patterns — **no cameras, no images, no PII**.

## Quickstart (local dev — Windows, Node.js 24 only)

```bash
npm install
npm run dev
```

- Web UI: http://localhost:5173
- API:    http://localhost:3000/api/v1

No PostgreSQL, Redis, Python, or Docker required locally. The API boots in
mock mode: a JSON-file data store seeded from `/mocks`, an in-process job
queue, a mock AI analytics provider, and a synthetic sensor-data simulator.

**Demo credentials** (all use password `Demo!234`):

| Email | Role |
|---|---|
| admin@wisense.local | Admin |
| analyst@wisense.local | Analyst |
| viewer@wisense.local | Viewer |

Reset local data (reseeds from `/mocks` on next start): `npm run reset:data`

## Repository layout

```
apps/web      React 19 + Vite 8 + Tailwind 4 + React Router 7 + PWA
apps/api      NestJS API (Node 24) — mock/sqlite/prisma data modes
apps/ai-svc   Python FastAPI analytics service (VPS ONLY — never needed locally)
packages/shared  Shared TypeScript types, zod schemas, RBAC matrix
infra/        Dockerfiles + Nginx config (VPS only)
mocks/        Committed seed data (users, sensors, reports)
docs/         PRD, architecture, API spec, data model, security, deployment, local dev guide
```

## The local / VPS split (do not break this)

All environment-dependent behavior lives behind three interfaces in the API,
selected by env vars at bootstrap — business code never branches on environment:

| Interface | Local (default) | VPS | Env var |
|---|---|---|---|
| `DataStore` | JSON file store (`.data/`) | Prisma 7 → PostgreSQL 18 | `DATA_MODE` |
| `QueueService` | in-process queue | BullMQ → Redis | `QUEUE_MODE` |
| `AnalyticsProvider` | deterministic mock | HTTP → FastAPI ai-svc | `AI_MODE` |

`prisma`, `@prisma/client`, and `bullmq` are intentionally **not** in
`apps/api/package.json` — they are installed inside the Docker image at VPS
build time (see `infra/docker/Dockerfile.api`), so local installs stay light
and local mode can never accidentally depend on them.

## Documentation

| Doc | Purpose |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Product requirements |
| [docs/architecture.md](docs/architecture.md) | System architecture & mode matrix |
| [docs/api-spec.md](docs/api-spec.md) | REST API specification |
| [docs/data-model.md](docs/data-model.md) | Entities, JSON store shape, Prisma mapping |
| [docs/security.md](docs/security.md) | Auth, RBAC, privacy model |
| [docs/deployment-vps.md](docs/deployment-vps.md) | Ubuntu 24.04 + Docker Compose deployment |
| [docs/local-dev-guide.md](docs/local-dev-guide.md) | Windows local development guide |

## License

Internal project — Trans Maldivian Airways IT.
