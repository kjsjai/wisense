# WiSense — System Architecture

## 1. High-Level Diagram

```
                    ┌────────────────────────────────────────────────┐
 LOCAL (Windows)    │                 VPS (Ubuntu 24.04)             │
                    │                                                │
 ┌──────────┐       │   ┌───────┐    ┌─────────────────────────┐     │
 │ Vite dev │       │   │ Nginx │───▶│ web (static React build)│     │
 │ :5173    │       │   │ :80/  │    └─────────────────────────┘     │
 └────┬─────┘       │   │ 443   │───▶┌──────────────┐                │
      │ /api proxy  │   └───────┘    │ api (NestJS) │──┬─Prisma 7──▶ PostgreSQL 18
      ▼             │        │       │ :3000        │  │             │
 ┌──────────────┐   │        │       └──────┬───────┘  └─BullMQ────▶ Redis
 │ api (NestJS) │   │        │              │ HTTP         ▲         │
 │ :3000        │   │        └──(internal)─▶│              │         │
 │ DATA_MODE=   │   │                ┌──────▼───────┐  ┌───┴──────┐  │
 │  mock        │   │                │ ai-svc       │  │ worker   │  │
 │ ┌──────────┐ │   │                │ FastAPI :8000│  │ (BullMQ  │  │
 │ │JSON store│ │   │                └──────────────┘  │ consumer)│  │
 │ │mem queue │ │   │                                  └──────────┘  │
 │ │mock AI   │ │   └────────────────────────────────────────────────┘
 │ │simulator │ │
 │ └──────────┘ │
 └──────────────┘
```

## 2. The Separation Mechanism (load-bearing)

All environment-dependent behavior sits behind **three NestJS provider
interfaces**, selected once at bootstrap from env vars. Business code never
branches on environment.

| Interface | Token | Local impl | VPS impl | Selector |
|---|---|---|---|---|
| `DataStore` | `DATA_STORE` | `JsonFileStore` (`src/datastore/json/`) | `PrismaStore` (`src/datastore/prisma/`) | `DATA_MODE=mock\|sqlite\|prisma` |
| `QueueService` | `QUEUE_SERVICE` | `InProcessQueue` (`src/queue/memory/`) | `BullMqQueue` (`src/queue/bullmq/`) | `QUEUE_MODE=memory\|bullmq` |
| `AnalyticsProvider` | `ANALYTICS_PROVIDER` | `MockAnalyticsProvider` | `HttpAnalyticsProvider` → ai-svc | `AI_MODE=mock\|http` |

### Rules that keep the split clean

1. **Dynamic imports for VPS deps.** `PrismaStore` and `BullMqQueue` are loaded
   with `await import(...)` inside their module factories, only when their mode
   is selected. `@prisma/client`, `prisma`, `bullmq`, and `ioredis` are NOT in
   `apps/api/package.json` — they are installed inside
   `infra/docker/Dockerfile.api` at image build time. Local `npm install`
   therefore never needs them, and local mode physically cannot depend on them.
2. **ai-svc is API-internal.** The frontend never calls the Python service;
   only `HttpAnalyticsProvider` does, over the internal Docker network. That is
   why local dev needs no Python at all.
3. **Shared DTOs.** `packages/shared` holds the TypeScript types + zod schemas
   for every request/response. Web and API both import them, so mock and real
   payloads cannot drift. The pydantic models in ai-svc mirror them (snake_case;
   the HTTP provider owns the mapping).
4. **Contract tests.** `apps/api/test/datastore.contract.spec.ts` runs the same
   suite against every `DataStore` implementation. CI runs the Prisma variant
   against a Postgres service container.
5. **Env in one place.** `src/config/env.ts` is the only file that reads
   `process.env`, validates with zod, defaults everything to local-safe values,
   and fail-fasts on dangerous production misconfiguration.

## 3. Service Communication Flow

1. **Browser → API** — REST/JSON with `Authorization: Bearer <jwt>`.
   Local: Vite proxies `/api` → `localhost:3000`. VPS: Nginx proxies `/api/` →
   `api:3000`. The frontend code is identical in both.
2. **API → DataStore** — repository-style async interface (`datastore.interface.ts`).
3. **API → Queue** — `queue.enqueue("report.generate", { reportId })`.
   Handlers are registered by owning services (`ReportsService`), so the same
   handler code runs in-process locally and inside the worker container on VPS.
   Job state is always mirrored to `Report.status`; the UI polls the API only.
4. **API/worker → ai-svc** — `POST /analyze/occupancy`, `POST /analyze/anomalies`
   (internal network only; never exposed by Nginx).
5. **Sensing input** — Local: `SensorSimulatorService` writes synthetic events
   on an interval (`SENSOR_SIM=on`). VPS: collectors POST to
   `/api/v1/ingest/events` with an `x-api-key` header (`INGEST_API_KEY`).

## 4. Mock Service Strategy

- **Determinism:** seeded PRNG (`SENSOR_SIM_SEED`, default 42) so demo charts
  are stable across restarts.
- **Realism:** the simulator models a daily occupancy curve per zone (near-zero
  22:00–06:00, peaks 09:00–11:00 and 14:00–16:00) plus noise and ~2% anomaly
  bursts; on first boot it backfills 7 days of history at 5-minute resolution.
- **Persistence:** `JsonFileStore` seeds from `/mocks/*.json`, holds data in
  memory, and persists mutations to the git-ignored `.data/` directory with
  debounced atomic writes. `npm run reset:data` restores pristine seeds.
- **Queue realism:** the in-process queue delays jobs ~2 s so the UI's
  queued/running/completed states are exercised locally.

## 5. Frontend Mode Switching

The frontend has ONE API client (`src/lib/api.ts`) and always talks to the
NestJS API — locally that API simply runs in mock data mode, so there is no
"mock frontend" vs "real frontend" drift.

- `VITE_API_BASE_URL` (default `/api`): dev proxy locally, Nginx on VPS.
- `VITE_API_MODE=msw` (optional): starts MSW with fixtures for pure UI work
  with the API not running. See `src/lib/msw/browser.ts`.

## 6. Directory Map

```
apps/web/src
  app/        router, guards, layout shell
  features/   auth, dashboard, reports, settings (one folder per feature)
  components/ ui primitives
  lib/        api client, theme, optional msw
apps/api/src
  config/     env schema (single process.env reader)
  auth/       controller, service, jwt guard, roles guard/decorator
  users/ sensing/ analytics/ reports/ settings/   feature modules
  datastore/  DataStore interface + json/ prisma/ implementations
  queue/      QueueService interface + memory/ bullmq/ implementations
  common/     error envelope filter, zod body validation
apps/ai-svc   FastAPI (VPS only)
packages/shared  types, zod schemas, RBAC matrix, constants
infra/        Dockerfiles + nginx config (VPS only)
mocks/        committed seeds     .data/  local mutated state (git-ignored)
```
