import { z } from "zod";

/**
 * Environment schema — the single place environment variables are read.
 * Every value has a safe LOCAL default (mock everything); the VPS compose
 * file overrides them. Business code imports `env`, never process.env.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().default(3000),

  // Mode selectors — the local/VPS architecture split.
  DATA_MODE: z.enum(["mock", "sqlite", "prisma"]).default("mock"),
  QUEUE_MODE: z.enum(["memory", "bullmq"]).default("memory"),
  AI_MODE: z.enum(["mock", "http"]).default("mock"),

  // Auth.
  JWT_SECRET: z.string().default("dev-insecure-jwt-secret"),
  JWT_REFRESH_SECRET: z.string().default("dev-insecure-refresh-secret"),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL: z.string().default("7d"),

  // Sensor simulator (local realism).
  SENSOR_SIM: z.enum(["on", "off"]).default("on"),
  SENSOR_SIM_INTERVAL_MS: z.coerce.number().default(10_000),
  SENSOR_SIM_SEED: z.coerce.number().default(42),

  // VPS-only integrations (unused in mock modes).
  DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().optional(),
  AI_SVC_URL: z.string().optional(),
  INGEST_API_KEY: z.string().default("dev-ingest-key"),

  EVENT_RETENTION_DAYS: z.coerce.number().default(90),
});

export const env = envSchema.parse(process.env);

// Fail fast on dangerous VPS misconfiguration.
if (env.NODE_ENV === "production") {
  if (env.JWT_SECRET.startsWith("dev-insecure")) {
    throw new Error("JWT_SECRET must be set in production");
  }
  if (env.DATA_MODE === "prisma" && !env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required when DATA_MODE=prisma");
  }
  if (env.QUEUE_MODE === "bullmq" && !env.REDIS_URL) {
    throw new Error("REDIS_URL is required when QUEUE_MODE=bullmq");
  }
  if (env.AI_MODE === "http" && !env.AI_SVC_URL) {
    throw new Error("AI_SVC_URL is required when AI_MODE=http");
  }
  if (env.INGEST_API_KEY === "dev-ingest-key") {
    throw new Error("INGEST_API_KEY must be set to a strong value in production");
  }
}
