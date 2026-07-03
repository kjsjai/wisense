export const API_PREFIX = "/api/v1";

export const REPORT_TYPES = [
  { value: "occupancy-summary", label: "Occupancy Summary" },
  { value: "activity-trend", label: "Activity Trend" },
  { value: "presence-audit", label: "Presence Audit" },
] as const;

export const DEVICE_TYPES = [
  { value: "esp32", label: "ESP32 sensor node" },
  { value: "ap", label: "Access point (RSSI)" },
  { value: "other", label: "Other" },
] as const;

/** Dashboard polling cadence (ms). */
export const DASHBOARD_REFRESH_MS = 15_000;
/** Report status polling cadence (ms). */
export const REPORT_POLL_MS = 2_000;
