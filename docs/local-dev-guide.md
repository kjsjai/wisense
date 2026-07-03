# WiSense — Local Development Guide (Windows)

## Prerequisites

- **Node.js 24** — that's it.
- No PostgreSQL. No Redis. No Python. No Docker. No WSL requirement.
- Editor of your choice; all scripts are Windows-safe (cross-env, no bash-isms).

## First run

```bash
git clone <repo> wisense
cd wisense
npm install
npm run dev
```

- Web UI: http://localhost:5173 (Vite dev server, proxies `/api` → :3000)
- API: http://localhost:3000/api/v1 (NestJS watch mode, all-mock defaults)

Sign in with a demo account (password `Demo!234` for all three):

| Email | Role | Sees |
|---|---|---|
| admin@wisense.local | Admin | everything incl. Settings |
| analyst@wisense.local | Analyst | dashboard, reports (create/export) |
| viewer@wisense.local | Viewer | dashboard, reports (read-only) |

## What runs in local mode

With no `.env` file at all, `apps/api/src/config/env.ts` defaults to:

| Setting | Value | Effect |
|---|---|---|
| DATA_MODE | mock | `JsonFileStore`: seeds from `/mocks`, persists to `.data/` |
| QUEUE_MODE | memory | report jobs run in-process (~2 s artificial delay) |
| AI_MODE | mock | analytics computed in-process, no Python anywhere |
| SENSOR_SIM | on | synthetic SensingEvents every 10 s + 7-day backfill |

Prisma, BullMQ, and the FastAPI service are not just unused locally — their
packages are not even installed (they are added inside the Docker image at VPS
build time). If you see a Prisma or Redis error locally, something violated
the architecture split; check `DATA_MODE`/`QUEUE_MODE`.

## Daily workflows

| Task | Command |
|---|---|
| Run both apps | `npm run dev` |
| API only / web only | `npm run dev:api` / `npm run dev:web` |
| Reset local data to pristine seeds | `npm run reset:data` (deletes `.data/`) |
| Type-check everything | `npm run lint` |
| Run API tests (incl. DataStore contract) | `npm run test -w apps/api` |
| Full build | `npm run build` |

## Mock data system

- **Seeds** live in `/mocks` (committed): `users.json`, `sensors.json`
  (1 site, 5 zones, 8 sensors), `reports.json` (3 samples).
- **Mutated state** lives in `.data/` (git-ignored). The store prefers `.data/`
  over `/mocks`, so your local changes survive restarts until you reset.
- **Simulator** (`apps/api/src/sensing/simulator.service.ts`): seeded PRNG
  (`SENSOR_SIM_SEED=42`) drives a per-zone time-of-day occupancy curve with
  noise and occasional anomaly bursts. Tune cadence with
  `SENSOR_SIM_INTERVAL_MS`; disable with `SENSOR_SIM=off`.

## Frontend-only mode (optional)

To work on UI with the API stopped: set `VITE_API_MODE=msw` (see
`apps/web/src/lib/msw/browser.ts` — handlers are a TODO; until implemented it
warns and falls back to live mode).

## Troubleshooting (Windows)

| Symptom | Fix |
|---|---|
| `EADDRINUSE :3000/:5173` | something else owns the port — `netstat -ano \| findstr :3000`, stop it, or set `API_PORT` |
| Login fails after editing mocks/users.json | you edited the seed but `.data/users.json` still holds old state — `npm run reset:data` |
| Charts look empty | simulator needs a tick or two; check the API console for `[sensor-sim] on` |
| npm workspace resolution errors | run `npm install` from the repo ROOT (never inside apps/) |
| PowerShell blocks npm scripts | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |

## Rules of the repo

1. Never import `@prisma/client`, `bullmq`, or call ai-svc outside the
   designated implementation folders (`datastore/prisma`, `queue/bullmq`,
   `analytics/http-analytics.provider.ts`).
2. New DTOs go in `packages/shared` first; web and api import from there.
3. New endpoints: add zod schema → controller with `@RequirePermission` →
   update docs/api-spec.md.
4. Keep the DataStore contract tests passing for the JSON store with every
   change; they are what make the VPS swap safe.
