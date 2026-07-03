import type {
  ActivityPoint,
  AnalyticsSummary,
  AnomalyFlag,
} from "@wisense/shared";

export interface ActivityQuery {
  zoneId?: string;
  from?: string;
  to?: string;
  bucket: "minute" | "hour" | "day";
}

/**
 * The AI/analytics boundary.
 *
 * Implementations:
 *  - MockAnalyticsProvider (AI_MODE=mock, default local): deterministic,
 *    seeded synthetic analytics computed in-process from stored events.
 *  - HttpAnalyticsProvider (AI_MODE=http, VPS ONLY): calls the Python
 *    FastAPI ai-svc (statsmodels/OR-Tools live there, never in Node).
 *
 * The frontend NEVER talks to ai-svc directly — only through the API via
 * this interface, which is why local dev needs no Python at all.
 */
export interface AnalyticsProvider {
  summary(): Promise<AnalyticsSummary>;
  activity(q: ActivityQuery): Promise<ActivityPoint[]>;
  occupancy(zoneId: string, from?: string, to?: string): Promise<ActivityPoint[]>;
  anomalies(from?: string, to?: string): Promise<AnomalyFlag[]>;
}

export const ANALYTICS_PROVIDER = Symbol("ANALYTICS_PROVIDER");
