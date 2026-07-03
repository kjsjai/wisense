import { Inject, Injectable } from "@nestjs/common";
import type {
  ActivityPoint,
  AnalyticsSummary,
  AnomalyFlag,
  SensingEvent,
  ZoneSummary,
} from "@wisense/shared";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";
import type { ActivityQuery, AnalyticsProvider } from "./analytics.provider";

const ALL = 1_000_000; // internal queries are unpaginated

/**
 * LOCAL analytics (AI_MODE=mock): real aggregation over stored
 * SensingEvents — the same computations the VPS ai-svc will perform with
 * statsmodels, in plain TypeScript. Nothing here is random; every number on
 * the dashboard traces back to persisted events from the DSP pipeline.
 */
@Injectable()
export class MockAnalyticsProvider implements AnalyticsProvider {
  constructor(@Inject(DATA_STORE) private readonly store: DataStore) {}

  async summary(): Promise<AnalyticsSummary> {
    const [zones, sensors] = await Promise.all([
      this.store.listZones(),
      this.store.listSensors(),
    ]);
    const now = Date.now();
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);

    const [today, last24h] = await Promise.all([
      this.events({ from: midnight.toISOString() }),
      this.events({ from: new Date(now - 24 * 3600 * 1000).toISOString() }),
    ]);

    const zoneSummaries: ZoneSummary[] = zones.map((zone) => {
      const zoneEvents = last24h.filter((e) => e.zoneId === zone.id);
      const recent = zoneEvents.filter((e) => Date.parse(e.ts) > now - 90_000);
      const presence = recent.some((e) => e.presence);
      const occupancyEstimate = recent.length
        ? Math.max(...recent.map((e) => e.deviceCount))
        : 0;
      return {
        zoneId: zone.id,
        name: zone.name,
        presence,
        occupancyEstimate,
        trend: this.trend(zoneEvents, now),
      };
    });

    return {
      asOf: new Date().toISOString(),
      currentOccupancy: zoneSummaries.reduce((a, z) => a + z.occupancyEstimate, 0),
      activeSensors: sensors.filter((s) => s.status === "online").length,
      sensorsTotal: sensors.length,
      detectionsToday: today.filter((e) => e.presence).length,
      anomalies24h: last24h.filter((e) => e.anomaly).length,
      zones: zoneSummaries,
    };
  }

  async activity(q: ActivityQuery): Promise<ActivityPoint[]> {
    const from = q.from ?? new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const events = await this.events({ from, to: q.to, zoneId: q.zoneId });
    return this.bucketize(events, q.bucket);
  }

  async occupancy(zoneId: string, from?: string, to?: string): Promise<ActivityPoint[]> {
    const events = await this.events({
      zoneId,
      from: from ?? new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
      to,
    });
    return this.bucketize(events, "hour");
  }

  async anomalies(from?: string, to?: string): Promise<AnomalyFlag[]> {
    const events = await this.events({
      from: from ?? new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
      to,
    });
    return events
      .filter((e) => e.anomaly)
      .slice(-100)
      .map((e) => {
        const hour = new Date(e.ts).getHours();
        const afterHours = hour >= 21 || hour < 6;
        return {
          ts: e.ts,
          zoneId: e.zoneId,
          kind: afterHours ? ("after-hours-presence" as const) : ("variance-spike" as const),
          detail: afterHours
            ? `Presence detected at ${new Date(e.ts).toLocaleTimeString()} outside allowed hours`
            : `Motion spike (score ${e.motionScore.toFixed(2)}) exceeded variance threshold`,
        };
      })
      .reverse();
  }

  // ---- helpers ----

  private async events(f: { zoneId?: string; from?: string; to?: string }): Promise<SensingEvent[]> {
    const r = await this.store.queryEvents({ ...f, page: 1, pageSize: ALL });
    return r.data;
  }

  /** Compare mean motion of the last 15 min vs the prior 15 min (±25% band). */
  private trend(events: SensingEvent[], now: number): "rising" | "falling" | "stable" {
    const win = 15 * 60 * 1000;
    const cur = events.filter((e) => Date.parse(e.ts) > now - win);
    const prev = events.filter((e) => {
      const t = Date.parse(e.ts);
      return t <= now - win && t > now - 2 * win;
    });
    const avg = (xs: SensingEvent[]) =>
      xs.length ? xs.reduce((a, e) => a + e.motionScore, 0) / xs.length : 0;
    const a = avg(cur);
    const b = avg(prev);
    if (a > b * 1.25 && a > 0.02) return "rising";
    if (a < b * 0.75) return "falling";
    return "stable";
  }

  private bucketize(events: SensingEvent[], bucket: "minute" | "hour" | "day"): ActivityPoint[] {
    const sizeMs = bucket === "minute" ? 60_000 : bucket === "hour" ? 3_600_000 : 86_400_000;
    const buckets = new Map<number, { motion: number; occ: number; n: number }>();
    for (const e of events) {
      const key = Math.floor(Date.parse(e.ts) / sizeMs) * sizeMs;
      const b = buckets.get(key) ?? { motion: 0, occ: 0, n: 0 };
      b.motion += e.motionScore;
      b.occ += e.deviceCount;
      b.n += 1;
      buckets.set(key, b);
    }
    return [...buckets.entries()]
      .sort(([a], [b]) => a - b)
      .map(([key, b]) => ({
        ts: new Date(key).toISOString(),
        motionScore: Math.round((b.motion / b.n) * 1000) / 1000,
        occupancyEstimate: Math.round((b.occ / b.n) * 10) / 10,
      }));
  }
}
