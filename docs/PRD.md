# WiSense Monitoring System — Product Requirements Document

**Version:** 1.0 · **Date:** 2026-07-02 · **Status:** Approved for scaffold

## 1. Problem Statement

Organizations need occupancy and activity insight for physical spaces (offices,
lounges, terminals, back-of-house areas) without deploying cameras. Cameras raise
privacy, consent, and data-protection concerns and are unwelcome in many spaces.
Wi-Fi signal patterns — variance in RSSI/CSI observed by existing access points
and low-cost sensor nodes — indicate human presence, movement intensity, and
occupancy trends without capturing images or identities.

WiSense turns that raw signal abstraction into dashboards, analytics, and
exportable reports with role-based access control.

## 2. Goals

1. Detect and visualize presence and activity per zone using Wi-Fi sensing data
   (simulated initially; real ingestion endpoint ready for future collectors).
2. Clean, responsive dashboard (dark/light) with overview metrics, charts, and
   sensing summaries.
3. Report generation with filtering (date range, location/zone, device type),
   CSV export, and a PDF placeholder.
4. RBAC with three roles (Admin / Analyst / Viewer), editable credentials, and
   user profiles.
5. **Local-first development:** the entire system runs on a Windows laptop with
   only Node.js 24 installed — no PostgreSQL, Redis, Python, or Docker.
6. **Production-ready split:** deploys to an Ubuntu 24.04 VPS with PostgreSQL 18,
   Redis + BullMQ, a Python FastAPI AI service, Docker Compose, and Nginx —
   changing configuration only, never application code.

## 3. Non-Goals (v1)

- Real CSI hardware ingestion pipelines (the sensing layer is an abstraction; a
  built-in simulator feeds it).
- Person identification, individual tracking, or biometric inference — explicitly
  excluded as a privacy commitment, not just deferred.
- Multi-tenancy, SSO/LDAP, native mobile apps.
- Real PDF rendering (placeholder endpoint returns 501).
- Sub-second real-time streaming (v1 polls at 5–30 s cadence).

## 4. User Roles & Personas

| Role | Persona | Capabilities |
|---|---|---|
| **Admin** | IT administrator | Everything: user management, role assignment, system configuration, audit log, all analytics/reports |
| **Analyst** | Facilities / operations analyst | Dashboards, advanced analytics (anomalies), create/generate/export reports, delete own reports, edit own profile |
| **Viewer** | Duty manager / stakeholder | View dashboards and existing reports; edit own profile |

The full permission matrix lives in `packages/shared/src/rbac.ts` and is the
single authority for both API enforcement and UI visibility.

## 5. Feature Breakdown & Acceptance Criteria

### 5.1 Authentication
- Login page with email/password; JWT access token (15 min) + rotating refresh
  token (7 days).
- Profile page: edit name and theme preference; change password (revokes all
  other sessions).
- Acceptance: invalid credentials produce a generic error; disabled users cannot
  log in; refresh rotation invalidates the used token.

### 5.2 Dashboard
- KPI cards: current occupancy, active sensors (x/y), detections today,
  anomalies (24 h).
- Zone table with live presence indicator, occupancy estimate, and trend.
- Charts (TODO milestone 2): activity over time (bucketed), occupancy by
  location.
- Auto-refresh every 15 s.
- Acceptance: renders with simulated data out of the box on a fresh clone.

### 5.3 Reports & Analytics
- Report list (paginated, newest first), detail view with summary JSON.
- New-report wizard: type (occupancy-summary / activity-trend / presence-audit),
  date range, zones, device types.
- Async generation with visible queued → running → completed states.
- CSV download; PDF button present but disabled ("coming soon", API returns 501).
- Acceptance: a queued report completes within seconds locally; Viewer cannot
  create reports (UI hidden AND API returns 403).

### 5.4 Settings (Admin only)
- User management: create, edit, role assignment, enable/disable.
- System configuration: event retention days, detection sensitivity, AI service
  toggle.
- Audit log viewer.
- Acceptance: non-admin requests to any /users or /settings endpoint return 403.

### 5.5 UI Shell
- Responsive sidebar layout; dark/light toggle persisted in localStorage.
- PWA installable (vite-plugin-pwa manifest).

## 6. Data Flow Overview

```
Sensor abstraction (simulator locally | POST /ingest/events on VPS)
        │ SensingEvent (zone-aggregate, PII-free)
        ▼
NestJS API ──> DataStore (JSON files locally | PostgreSQL via Prisma on VPS)
        │
        ├── analytics requests ──> AnalyticsProvider (mock | FastAPI ai-svc)
        └── report jobs ─────────> QueueService (in-process | BullMQ/Redis)
        ▼
React dashboard (REST/JSON, JWT)
```

## 7. Local vs VPS Architecture Split

See [architecture.md](architecture.md) for full detail. Summary:

| Concern | Local (Windows, Node only) | VPS (Ubuntu 24.04) |
|---|---|---|
| Database | JSON file store (`.data/`, seeded from `/mocks`) | PostgreSQL 18 via Prisma 7 |
| Queue | In-process (immediate + setInterval) | Redis + BullMQ, worker container |
| AI analytics | Mock provider in-process | Python FastAPI ai-svc |
| Sensor data | Built-in seeded simulator | Ingestion endpoint (API key) |
| Serving | Vite dev server + Nest watch | Nginx → static build + API |
| Selector | `DATA_MODE=mock QUEUE_MODE=memory AI_MODE=mock` (defaults) | `prisma / bullmq / http` |

**Invariant:** business code depends only on the `DataStore`, `QueueService`,
and `AnalyticsProvider` interfaces. Nothing outside the three implementation
folders may import Prisma, BullMQ, or call ai-svc.

## 8. Security Model (RBAC)

See [security.md](security.md). Highlights: bcryptjs password hashing; JWT with
rotating hashed refresh tokens; guard chain (`JwtAuthGuard` → `RolesGuard`)
enforcing the shared permission matrix; audit logging of auth and admin events;
login rate-limiting at Nginx on the VPS.

## 9. Analytics Scope (Wi-Fi Sensing Abstraction)

The system consumes a normalized `SensingEvent`: `{ sensorId, zoneId, ts,
presence, motionScore (0–1), deviceCount, signalQuality (0–1), anomaly? }`.
This deliberately excludes MAC addresses, raw signal captures, and anything
person-identifying.

Analytics over these events:
- Occupancy timeline and per-zone estimates
- Peak-hour and dwell analysis
- Anomaly flags: variance spikes, after-hours presence, sensor dropout
- Weekly heatmaps (milestone 2)

Locally, the mock provider computes these in-process. On the VPS, the FastAPI
service may additionally apply statsmodels (trend/seasonality decomposition)
and OR-Tools (sensor placement/coverage optimization) — both optional and
VPS-only.

## 10. Roadmap

| Milestone | Scope |
|---|---|
| M1 (scaffold — this repo) | Structure, docs, interfaces, mock seeds, auth skeleton |
| M2 (local MVP) | JsonFileStore persistence, simulator curves, mock analytics aggregation, dashboard charts, report generation + CSV |
| M3 (hardening) | Change-password, user management UI, audit log, contract tests green |
| M4 (VPS) | PrismaStore, BullMQ worker, ai-svc occupancy/anomaly endpoints, compose deploy, TLS |
| M5 (real sensing) | Collector integration via /ingest/events, PDF export |
