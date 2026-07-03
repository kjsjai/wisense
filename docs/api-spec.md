# WiSense — REST API Specification

Base URL: `/api/v1` · Auth: `Authorization: Bearer <accessToken>` unless noted.

## Conventions

**Error envelope** (every non-2xx response):
```json
{ "error": { "code": "FORBIDDEN", "message": "Insufficient role for this action" } }
```
Codes: `VALIDATION` (400), `UNAUTHORIZED` (401), `INVALID_CREDENTIALS` (401),
`FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `RATE_LIMITED` (429),
`INTERNAL` (500), `NOT_IMPLEMENTED` (501).

**Pagination** (all list endpoints): `?page=1&pageSize=20&sort=-createdAt`
```json
{ "data": [], "meta": { "page": 1, "pageSize": 20, "total": 57 } }
```

All request bodies are validated against the zod schemas in
`packages/shared/src/schemas.ts` — that file is normative for field rules.

---

## Auth

| Method | Path | Auth | Permission |
|---|---|---|---|
| POST | /auth/login | none | — |
| POST | /auth/refresh | none (refresh token in body) | — |
| POST | /auth/logout | bearer | — |
| GET | /auth/me | bearer | — |
| PATCH | /auth/me | bearer | profile.edit.own |
| POST | /auth/change-password | bearer | profile.edit.own |

### POST /auth/login
```json
// request
{ "email": "admin@wisense.local", "password": "Demo!234" }
// 200
{
  "accessToken": "eyJhbGciOi...",
  "refreshToken": "3f2b...9c",
  "user": { "id": "u_01", "email": "admin@wisense.local", "name": "System Admin",
            "role": "admin", "status": "active", "themePref": "dark",
            "createdAt": "2026-06-01T08:00:00.000Z", "updatedAt": "2026-06-01T08:00:00.000Z" }
}
// 401 → { "error": { "code": "INVALID_CREDENTIALS", "message": "Email or password is incorrect" } }
```

### POST /auth/refresh
```json
// request
{ "refreshToken": "3f2b...9c" }
// 200 — same shape as login; the used refresh token is revoked (rotation)
```

### POST /auth/change-password
```json
// request
{ "currentPassword": "Demo!234", "newPassword": "N3w!Passw0rd" }
// 200 → { "ok": true }   (all other sessions revoked)
```

---

## Users (Admin only — permission `users.manage`)

| Method | Path | Notes |
|---|---|---|
| GET | /users | paginated |
| POST | /users | create with initial password |
| GET | /users/:id | |
| PATCH | /users/:id | name / role / status |
| DELETE | /users/:id | cannot delete self or last admin |

### POST /users
```json
// request
{ "email": "new.analyst@wisense.local", "name": "New Analyst",
  "role": "analyst", "password": "Initial!Pass1" }
// 201 — public user object (never includes passwordHash)
```

### PATCH /users/:id
```json
// request
{ "role": "viewer", "status": "disabled" }
// 200 — updated user; disabling revokes all of the user's sessions
```

---

## Sensing

| Method | Path | Auth | Permission |
|---|---|---|---|
| GET | /sensors | bearer | dashboard.view |
| GET | /sensing/events | bearer | analytics.view |
| POST | /ingest/events | `x-api-key` header | — (VPS collectors) |

### GET /sensors
```json
// 200
{ "sites": [ { "id": "s_hq", "name": "Headquarters", "timezone": "Indian/Maldives" } ],
  "zones": [ { "id": "z_lobby", "siteId": "s_hq", "name": "Lobby", "floor": "G", "areaSqm": 120 } ],
  "sensors": [ { "id": "sn_001", "zoneId": "z_lobby", "name": "Lobby North",
                 "deviceType": "esp32", "firmware": "1.4.2", "status": "online",
                 "installedAt": "2026-05-10T09:00:00.000Z" } ] }
```

### GET /sensing/events?zoneId=z_lobby&from=2026-07-01T00:00:00Z&pageSize=100
```json
// 200
{ "data": [ { "id": "ev_...", "sensorId": "sn_001", "zoneId": "z_lobby",
              "ts": "2026-07-01T09:10:00.000Z", "presence": true,
              "motionScore": 0.42, "deviceCount": 3, "signalQuality": 0.91 } ],
  "meta": { "page": 1, "pageSize": 100, "total": 8640 } }
```

### POST /ingest/events  (header: `x-api-key: <INGEST_API_KEY>`)
```json
// request — array, max 1000 per call
[ { "sensorId": "sn_001", "ts": "2026-07-02T09:00:00Z", "presence": true,
    "motionScore": 0.4, "deviceCount": 2, "signalQuality": 0.9 } ]
// 202 → { "accepted": 1 }
```

---

## Analytics

| Method | Path | Permission |
|---|---|---|
| GET | /analytics/summary | analytics.view |
| GET | /analytics/activity?zoneId&from&to&bucket=minute\|hour\|day | analytics.view |
| GET | /analytics/occupancy?zoneId&from&to | analytics.view |
| GET | /analytics/anomalies?from&to | analytics.advanced (Analyst+) |

### GET /analytics/summary
```json
// 200
{ "asOf": "2026-07-02T09:00:00Z",
  "currentOccupancy": 14, "activeSensors": 6, "sensorsTotal": 8,
  "detectionsToday": 412, "anomalies24h": 1,
  "zones": [ { "zoneId": "z_lobby", "name": "Lobby", "presence": true,
               "occupancyEstimate": 6, "trend": "rising" } ] }
```

### GET /analytics/activity?bucket=hour
```json
// 200
[ { "ts": "2026-07-02T08:00:00Z", "motionScore": 0.31, "occupancyEstimate": 9 },
  { "ts": "2026-07-02T09:00:00Z", "motionScore": 0.44, "occupancyEstimate": 14 } ]
```

### GET /analytics/anomalies
```json
// 200
[ { "ts": "2026-07-02T02:10:00Z", "zoneId": "z_server_room",
    "kind": "after-hours-presence", "detail": "Presence 02:10–02:25 outside allowed hours" } ]
```

---

## Reports

| Method | Path | Permission |
|---|---|---|
| GET | /reports | reports.view |
| POST | /reports | reports.create (Analyst+) — returns 202 |
| GET | /reports/:id | reports.view |
| GET | /reports/:id/export?format=csv\|pdf | reports.view |
| DELETE | /reports/:id | reports.delete.own (Admin may delete any) |

### POST /reports
```json
// request
{ "name": "Lobby – June", "type": "occupancy-summary",
  "filters": { "from": "2026-06-01", "to": "2026-06-30",
               "zoneIds": ["z_lobby"], "deviceTypes": ["esp32"] } }
// 202
{ "id": "r_105", "name": "Lobby – June", "type": "occupancy-summary",
  "status": "queued", "createdBy": "u_02",
  "createdAt": "2026-07-02T09:05:11Z",
  "filters": { "from": "2026-06-01", "to": "2026-06-30",
               "zoneIds": ["z_lobby"], "deviceTypes": ["esp32"] } }
// Client polls GET /reports/r_105 every 2 s until status is completed/failed.
```

### GET /reports/:id/export?format=csv
Returns `text/csv` with `Content-Disposition: attachment`.
`format=pdf` returns **501 NOT_IMPLEMENTED** in v1 (documented placeholder).

---

## Settings (Admin only)

| Method | Path | Permission |
|---|---|---|
| GET | /settings/config | settings.manage |
| PUT | /settings/config | settings.manage |
| GET | /settings/audit-log | audit.view |
| GET | /settings/wifi | settings.manage |
| PUT | /settings/wifi | settings.manage |
| POST | /settings/wifi/connect | settings.manage |
| POST | /settings/wifi/disconnect | settings.manage |

### Wi-Fi provisioning (Arduino Nano ESP32 sensing node)

```json
// PUT /settings/wifi — request (password is write-only, never returned)
{ "ssid": "MyHomeWiFi", "password": "SuperSecret1" }
// 200 (same shape for GET and connect/disconnect)
{ "deviceModel": "Arduino Nano ESP32", "ssid": "MyHomeWiFi", "passwordSet": true,
  "state": "idle", "detail": "credentials saved — not yet connected",
  "updatedAt": "2026-07-02T16:00:00.000Z" }
// POST /settings/wifi/connect drives state: scanning -> connecting -> connected
// (rssiDbm + ip populated) or failed. Clients poll GET /settings/wifi.
```

### PUT /settings/config
```json
// request
{ "eventRetentionDays": 90, "detectionSensitivity": 0.6, "aiServiceEnabled": true }
// 200 — echoes the stored config; change is audit-logged
```

### GET /settings/audit-log
```json
// 200
{ "data": [ { "id": "a_...", "ts": "2026-07-02T09:00:00Z", "actorId": "u_01",
              "action": "user.role.change", "target": "u_03",
              "detail": "viewer -> analyst" } ],
  "meta": { "page": 1, "pageSize": 50, "total": 12 } }
```
