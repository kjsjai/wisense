# WiSense — Data Model

Normative TypeScript definitions: `packages/shared/src/types.ts`.
VPS persistence mapping: `apps/api/prisma/schema.prisma` (keep in sync).

## Entity Relationship Overview

```
User ──< Session
User ──< Report
Site ──< Zone ──< SensorNode ──< SensingEvent
                 Zone ─────────< SensingEvent (denormalized zoneId for query speed)
SystemConfig (singleton)
AuditLog (append-only)
```

## Entities

### User
| Field | Type | Notes |
|---|---|---|
| id | string | `u_` prefix locally, cuid on VPS |
| email | string | unique, case-insensitive lookup |
| name | string | |
| role | `admin \| analyst \| viewer` | RBAC matrix in shared/rbac.ts |
| status | `active \| disabled` | disabled ⇒ sessions revoked, login blocked |
| passwordHash | string | bcryptjs; **never serialized to clients** |
| themePref | `light \| dark` | |
| createdAt / updatedAt | ISO datetime | |

### Session (refresh-token record)
| Field | Type | Notes |
|---|---|---|
| id | string | |
| userId | string | FK User |
| refreshTokenHash | string | sha256 of the opaque token; raw token never stored |
| expiresAt | ISO datetime | REFRESH_TOKEN_TTL from env |
| revokedAt | ISO datetime? | set on logout/rotation/password change |

### Site / Zone / SensorNode
Topology of monitored spaces. `SensorNode.deviceType`: `esp32` (CSI-capable
node), `ap` (RSSI-only access point), `other`. `status`: online / offline /
degraded.

### SensingEvent — the core abstraction
| Field | Type | Notes |
|---|---|---|
| id | string | |
| sensorId / zoneId | string | zoneId denormalized for query speed |
| ts | ISO datetime | |
| presence | boolean | human presence detected in the zone |
| motionScore | number 0–1 | movement intensity |
| deviceCount | int ≥ 0 | coarse estimate of distinct moving bodies |
| signalQuality | number 0–1 | weighting for analytics |
| anomaly | boolean? | set by ingest/simulator heuristics |

**Privacy invariant:** no MAC addresses, no identities, no raw CSI/RSSI
captures. Zone-level aggregates only. This is enforced at the type level —
adding an identifying field is a design change requiring a security review
(see security.md).

Volume note: 8 sensors × 6 events/min ≈ 70k rows/day. The retention job
(`maintenance.retention`) deletes rows older than
`SystemConfig.eventRetentionDays`. Indexes: `(zoneId, ts)`, `(sensorId, ts)`,
`(ts)`.

### Report
| Field | Type | Notes |
|---|---|---|
| id | string | |
| name | string | |
| type | `occupancy-summary \| activity-trend \| presence-audit` | |
| status | `queued \| running \| completed \| failed` | mirrors job state |
| createdBy | string | FK User; ownership drives delete permission |
| filters | ReportFilters (JSON) | from/to dates, zoneIds, deviceTypes, hours window |
| summary | JSON? | type-specific aggregate results |
| csv | string? | export payload (out-of-row locally; column on VPS, object storage later) |
| error | string? | failure reason |

### SystemConfig (singleton)
`eventRetentionDays` (1–3650), `detectionSensitivity` (0–1),
`aiServiceEnabled` (bool).

### AuditLog (append-only)
`ts, actorId, action, target?, detail?`. Actions include `auth.login`,
`auth.password.change`, `user.create`, `user.role.change`, `user.disable`,
`config.update`, `report.delete`.

## Storage Mapping

| Aspect | JsonFileStore (local) | PrismaStore (VPS) |
|---|---|---|
| Users/sessions/reports/config | in-memory Maps ⇄ `.data/*.json` (debounced atomic writes) | tables per schema.prisma |
| Events | in-memory array (capped ring buffer) | `SensingEvent` table with indexes |
| Report CSV | in-memory / `.data/reports/<id>.csv` | `Report.csv` column |
| Seeds | `/mocks/*.json` on first boot | `prisma migrate deploy` + seed script (M4) |
| IDs | prefixed counters/uuids | same format — IDs are opaque strings everywhere |

The contract test suite (`apps/api/test/datastore.contract.spec.ts`) is the
mechanism that keeps these two implementations behaviorally identical.
