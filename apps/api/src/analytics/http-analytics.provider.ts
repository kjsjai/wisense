import { Injectable } from "@nestjs/common";
import type {
  ActivityPoint,
  AnalyticsSummary,
  AnomalyFlag,
} from "@wisense/shared";
import { env } from "../config/env";
import type { ActivityQuery, AnalyticsProvider } from "./analytics.provider";

/**
 * VPS-ONLY analytics (AI_MODE=http): forwards to the Python FastAPI ai-svc
 * over the internal Docker network (AI_SVC_URL, default http://ai-svc:8000).
 *
 * TODO(impl):
 *  - POST {AI_SVC_URL}/analyze/occupancy with event windows
 *  - POST {AI_SVC_URL}/analyze/anomalies
 *  - timeout + circuit-breaker fallback to MockAnalyticsProvider results
 *    so a degraded ai-svc never takes the dashboard down.
 */
@Injectable()
export class HttpAnalyticsProvider implements AnalyticsProvider {
  private readonly baseUrl = env.AI_SVC_URL ?? "http://ai-svc:8000";

  summary(): Promise<AnalyticsSummary> {
    return this.todo();
  }
  activity(_q: ActivityQuery): Promise<ActivityPoint[]> {
    return this.todo();
  }
  occupancy(_zoneId: string, _from?: string, _to?: string): Promise<ActivityPoint[]> {
    return this.todo();
  }
  anomalies(_from?: string, _to?: string): Promise<AnomalyFlag[]> {
    return this.todo();
  }

  private todo(): never {
    throw new Error(
      `HttpAnalyticsProvider (${this.baseUrl}) not implemented yet (VPS milestone)`,
    );
  }
}
