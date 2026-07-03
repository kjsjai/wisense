// WiSense shared domain types.
// These are the single source of truth for DTO shapes across web, api, and mocks.

export type Role = "admin" | "analyst" | "viewer";
export type UserStatus = "active" | "disabled";
export type ThemePref = "light" | "dark";

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: UserStatus;
  themePref: ThemePref;
  createdAt: string;
  updatedAt: string;
}

/** Server-side only — never returned by the API. */
export interface UserRecord extends User {
  passwordHash: string;
}

export interface Session {
  id: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: string;
  createdAt: string;
  revokedAt?: string;
}

// ---- Sensing domain ----

export type DeviceType = "esp32" | "ap" | "other";
export type SensorStatus = "online" | "offline" | "degraded";

export interface Site {
  id: string;
  name: string;
  timezone: string;
}

export interface Zone {
  id: string;
  siteId: string;
  name: string;
  floor: string;
  areaSqm: number;
}

export interface SensorNode {
  id: string;
  zoneId: string;
  name: string;
  deviceType: DeviceType;
  firmware: string;
  status: SensorStatus;
  installedAt: string;
}

/**
 * Normalized Wi-Fi sensing observation. Deliberately zone-aggregate and
 * PII-free: no MAC addresses, no identities, no raw signal captures.
 */
export interface SensingEvent {
  id: string;
  sensorId: string;
  zoneId: string;
  ts: string;
  presence: boolean;
  /** Movement intensity, 0 (still/empty) .. 1 (high activity). */
  motionScore: number;
  /** Coarse estimate of distinct moving bodies in the zone. */
  deviceCount: number;
  /** Link quality 0..1 — used to weight analytics, not shown as-is. */
  signalQuality: number;
  anomaly?: boolean;
}

// ---- Analytics DTOs ----

export interface AnalyticsSummary {
  asOf: string;
  currentOccupancy: number;
  activeSensors: number;
  sensorsTotal: number;
  detectionsToday: number;
  anomalies24h: number;
  zones: ZoneSummary[];
}

export interface ZoneSummary {
  zoneId: string;
  name: string;
  presence: boolean;
  occupancyEstimate: number;
  trend: "rising" | "falling" | "stable";
}

export interface ActivityPoint {
  ts: string;
  motionScore: number;
  occupancyEstimate: number;
}

export interface AnomalyFlag {
  ts: string;
  zoneId: string;
  kind: "variance-spike" | "after-hours-presence" | "sensor-dropout";
  detail: string;
}

// ---- Reports ----

export type ReportType = "occupancy-summary" | "activity-trend" | "presence-audit";
export type ReportStatus = "queued" | "running" | "completed" | "failed";

export interface ReportFilters {
  from: string;
  to: string;
  zoneIds?: string[];
  deviceTypes?: DeviceType[];
  hours?: { from: string; to: string };
}

export interface Report {
  id: string;
  name: string;
  type: ReportType;
  status: ReportStatus;
  createdBy: string;
  createdAt: string;
  completedAt?: string;
  filters: ReportFilters;
  summary?: Record<string, unknown>;
  error?: string;
}

// ---- System config ----

export interface SystemConfig {
  eventRetentionDays: number;
  detectionSensitivity: number; // 0..1
  aiServiceEnabled: boolean;
}

export interface AuditLogEntry {
  id: string;
  ts: string;
  actorId: string;
  action: string;
  target?: string;
  detail?: string;
}

// ---- API envelope conventions ----

export interface ApiError {
  error: { code: string; message: string };
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number };
}
