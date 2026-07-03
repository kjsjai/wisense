import { z } from "zod";

// zod schemas for request validation — used by the API (pipes) and the
// frontend (form validation + MSW fixtures) so payloads cannot drift.

export const roleSchema = z.enum(["admin", "analyst", "viewer"]);
export const deviceTypeSchema = z.enum(["esp32", "ap", "other"]);

export const loginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(8),
  newPassword: z
    .string()
    .min(10)
    .regex(/[A-Z]/, "needs an uppercase letter")
    .regex(/[0-9]/, "needs a digit")
    .regex(/[^A-Za-z0-9]/, "needs a symbol"),
});

export const updateProfileSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  themePref: z.enum(["light", "dark"]).optional(),
});

export const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(80),
  role: roleSchema,
  password: z.string().min(10),
});

export const updateUserSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  role: roleSchema.optional(),
  status: z.enum(["active", "disabled"]).optional(),
});

export const reportFiltersSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  zoneIds: z.array(z.string()).optional(),
  deviceTypes: z.array(deviceTypeSchema).optional(),
  hours: z
    .object({
      from: z.string().regex(/^\d{2}:\d{2}$/),
      to: z.string().regex(/^\d{2}:\d{2}$/),
    })
    .optional(),
});

export const createReportSchema = z.object({
  name: z.string().min(1).max(120),
  type: z.enum(["occupancy-summary", "activity-trend", "presence-audit"]),
  filters: reportFiltersSchema,
});

// WPA2 constraints: SSID 1-32 chars, passphrase 8-63 chars.
export const wifiCredentialsSchema = z.object({
  ssid: z.string().min(1).max(32),
  password: z.string().min(8).max(63),
});

export const systemConfigSchema = z.object({
  eventRetentionDays: z.number().int().min(1).max(3650),
  detectionSensitivity: z.number().min(0).max(1),
  aiServiceEnabled: z.boolean(),
});

export const eventsQuerySchema = z.object({
  zoneId: z.string().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  deviceType: deviceTypeSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(50),
});

export const ingestEventSchema = z.object({
  sensorId: z.string(),
  ts: z.string().datetime(),
  presence: z.boolean(),
  motionScore: z.number().min(0).max(1),
  deviceCount: z.number().int().min(0),
  signalQuality: z.number().min(0).max(1),
});

/**
 * Raw RSSI batch from a sensing node (Arduino Nano ESP32 firmware).
 * The node sends unprocessed samples; ALL analysis (feature extraction,
 * classification, vitals) runs server-side in the sensing engine.
 */
export const ingestRssiSchema = z.object({
  sensorId: z.string().min(1),
  /** node sample rate, Hz (firmware default 10) */
  sampleRateHz: z.coerce.number().min(1).max(100).default(10),
  samples: z.array(z.number().min(-120).max(0)).min(1).max(2000),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type CreateReportRequest = z.infer<typeof createReportSchema>;
export type CreateUserRequest = z.infer<typeof createUserSchema>;
