# WiSense — Security Model

## 1. Authentication

- **Password storage:** bcryptjs (pure-JS bcrypt, cost 10) — no native build
  step on Windows. Password policy (enforced by shared zod schema): ≥10 chars,
  uppercase, digit, symbol.
- **Access token:** JWT (HS256, `JWT_SECRET`), 15-minute TTL, payload
  `{ sub, email, role }`.
- **Refresh token:** opaque random string, 7-day TTL, stored **hashed**
  (sha256) in the Session store, **rotated on every refresh** (the used token
  is revoked). Logout revokes the session; password change revokes all of the
  user's sessions.
- **Disabled users:** `status=disabled` blocks login AND invalidates existing
  access tokens at the guard (the guard re-checks the user record per request).
- Failed logins return a generic `INVALID_CREDENTIALS` message (no user
  enumeration).

**Known trade-off (M3 hardening item):** the SPA currently keeps tokens in
localStorage for simplicity. Before real deployment, move the refresh token to
an httpOnly SameSite cookie and keep only the short-lived access token in
memory.

## 2. Authorization (RBAC)

Single source of truth: `packages/shared/src/rbac.ts` (`PERMISSIONS` matrix).

| Permission | admin | analyst | viewer |
|---|---|---|---|
| dashboard.view / analytics.view / reports.view | ✔ | ✔ | ✔ |
| analytics.advanced (anomalies) | ✔ | ✔ | |
| reports.create / reports.delete.own | ✔ | ✔ | |
| reports.delete.any | ✔ | | |
| users.manage / settings.manage / audit.view | ✔ | | |
| profile.edit.own | ✔ | ✔ | ✔ |

Enforcement chain:
1. `JwtAuthGuard` — validates the bearer token, loads the live user record,
   rejects disabled users.
2. `RolesGuard` — reads `@RequirePermission(...)` metadata and checks the
   shared matrix.
3. Ownership checks in handlers where needed (e.g., report deletion).

The frontend uses the SAME matrix to hide UI (route loaders + conditional
rendering), but UI hiding is cosmetic — the API is the enforcement point.

Safety rules (M3): cannot delete/disable your own account; cannot demote or
disable the last active admin.

## 3. Input Validation

Every request body/query is validated against the shared zod schemas
(`zodBody()` helper) before reaching business logic; failures return the
standard `VALIDATION` envelope. The ingest endpoint additionally caps batch
size (1000 events) and requires the `x-api-key` header (`INGEST_API_KEY`,
constant-time comparison as an M3 item).

## 4. Transport & Perimeter (VPS)

- Nginx terminates TLS (certbot/Let's Encrypt); HTTP→HTTPS redirect once
  certificates are installed.
- Rate limiting on `/api/v1/auth/login` (10 req/min/IP, burst 5).
- Security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: strict-origin-when-cross-origin`.
- ai-svc, PostgreSQL, and Redis are on the internal Docker network only —
  never exposed through Nginx or published ports.
- Host hardening checklist in deployment-vps.md (UFW allow 22/80/443 only,
  fail2ban, unattended-upgrades).

## 5. Secrets Handling

- No secrets in the repository. `.env` is git-ignored; `.env.example` documents
  every variable with placeholder values.
- Local dev uses clearly-labeled insecure defaults; `config/env.ts` **refuses
  to start in production** with default JWT secrets or missing DATABASE_URL /
  REDIS_URL / AI_SVC_URL for the selected modes.
- Demo credentials (`Demo!234`) exist only in `/mocks/users.json` for local
  development and must never be seeded on a VPS.

## 6. Audit Logging

Append-only `AuditLog`: logins, password changes, user create/role-change/
disable, config updates, report deletions. Admin-visible via
`GET /settings/audit-log`.

## 7. Privacy & Data Minimization (core product commitment)

- **No cameras, no images — by design.** The system's premise is sensing
  without visual capture.
- `SensingEvent` contains **no MAC addresses, no device identifiers, no raw
  CSI/RSSI captures, no identities** — only zone-aggregate presence, motion
  intensity, coarse body-count estimates, and link quality. Adding any
  identifying field is a design change that requires a security review, not a
  routine PR.
- Person identification, individual tracking, and biometric inference are
  explicit non-goals (PRD §3).
- Configurable retention (`eventRetentionDays`, default 90) with an automated
  cleanup job; reports keep only aggregates.
- User PII is limited to name/email of system operators.

## 8. Threat Notes (v1 scope)

| Threat | Mitigation |
|---|---|
| Credential stuffing / brute force | Nginx rate limit, generic errors, bcrypt cost |
| Token theft (XSS) | CSP + httpOnly-cookie refresh flow (M3); React's default escaping; no `dangerouslySetInnerHTML` |
| Forged sensor data | `INGEST_API_KEY`; per-sensor keys + mTLS are M5 items |
| Privilege escalation | server-side matrix enforcement; last-admin protection |
| Data exfiltration via exports | exports carry only aggregates; audit-logged |
