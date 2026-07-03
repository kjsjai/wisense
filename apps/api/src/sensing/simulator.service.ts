import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import type { SensingEvent } from "@wisense/shared";
import { env } from "../config/env";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";
import { SensingEngineService } from "./engine.service";
import { mulberry32 } from "./dsp/rng";

/**
 * Sensor event recorder (SENSOR_SIM=on, default local; off on VPS).
 *
 * Every SENSOR_SIM_INTERVAL_MS it snapshots the sensing engine's per-zone
 * DSP readings (real feature extraction + classifier, ported from
 * wifi-densepose) and persists one SensingEvent per online sensor.
 *
 * On first boot with an empty store it backfills the previous 7 days at
 * 5-minute resolution from the same time-of-day occupancy curve, so the
 * dashboard's analytics have history immediately.
 */
@Injectable()
export class SensorSimulatorService implements OnModuleInit {
  constructor(
    @Inject(DATA_STORE) private readonly store: DataStore,
    private readonly engine: SensingEngineService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (env.SENSOR_SIM !== "on") return;
    await this.backfillIfEmpty();
    setInterval(() => {
      this.tick().catch((err) =>
        // eslint-disable-next-line no-console
        console.error("[sensor-sim] tick failed:", err),
      );
    }, env.SENSOR_SIM_INTERVAL_MS);
    // eslint-disable-next-line no-console
    console.log(
      `[sensor-sim] on — interval=${env.SENSOR_SIM_INTERVAL_MS}ms seed=${env.SENSOR_SIM_SEED} (DSP-backed)`,
    );
  }

  /** Snapshot engine readings into persisted SensingEvents. */
  private async tick(): Promise<void> {
    const sensors = await this.store.listSensors();
    const now = new Date();
    const nowIso = now.toISOString();
    const readings = new Map(this.engine.allReadings().map((r) => [r.zoneId, r]));

    const events: SensingEvent[] = [];
    for (const sensor of sensors) {
      if (sensor.status !== "online") continue;
      const r = readings.get(sensor.zoneId);
      if (!r) continue;
      // Normalize motion band power to a 0..1 motionScore (0.5 power ~ full);
      // zero when no presence so trends aren't driven by noise floor.
      const motionScore = r.result.presence
        ? Math.max(0, Math.min(1, r.features.motionBandPower / 0.5))
        : 0;
      const anomaly = this.isAnomalous(now.getHours(), sensor.zoneId, r.result.presence, motionScore);
      events.push({
        id: `ev_${now.getTime()}_${sensor.id}`,
        sensorId: sensor.id,
        zoneId: sensor.zoneId,
        ts: nowIso,
        presence: r.result.presence,
        motionScore: Math.round(motionScore * 1000) / 1000,
        deviceCount: r.personCount,
        signalQuality: Math.round(r.result.confidence * 100) / 100,
        ...(anomaly ? { anomaly: true } : {}),
      });
    }
    if (events.length) await this.store.insertEvents(events);
  }

  /** After-hours presence in restricted zones, or an extreme motion spike. */
  private isAnomalous(hour: number, zoneId: string, presence: boolean, motionScore: number): boolean {
    if (presence && zoneId === "z_server_room" && (hour >= 21 || hour < 6)) return true;
    return motionScore > 0.92;
  }

  /** Deterministic 7-day history at 5-minute resolution (seeded). */
  private async backfillIfEmpty(): Promise<void> {
    const existing = await this.store.queryEvents({ page: 1, pageSize: 1 });
    if (existing.total > 0) return;

    const sensors = (await this.store.listSensors()).filter((s) => s.status === "online");
    const rand = mulberry32(env.SENSOR_SIM_SEED ^ 0x7d7);
    const stepMs = 5 * 60 * 1000;
    const start = Date.now() - 7 * 24 * 3600 * 1000;
    const events: SensingEvent[] = [];

    for (let t = start; t < Date.now(); t += stepMs) {
      const d = new Date(t);
      const hour = d.getHours() + d.getMinutes() / 60;
      for (const sensor of sensors) {
        const p = this.engine.occupancyCurve(hour, sensor.zoneId);
        const presence = rand() < p;
        const moving = presence && rand() < 0.55;
        const motionScore = presence
          ? Math.min(1, (moving ? 0.35 + rand() * 0.45 : 0.03 + rand() * 0.1))
          : Math.round(rand() * 0.02 * 1000) / 1000;
        const anomaly = this.isAnomalous(d.getHours(), sensor.zoneId, presence, motionScore);
        events.push({
          id: `ev_bf_${t}_${sensor.id}`,
          sensorId: sensor.id,
          zoneId: sensor.zoneId,
          ts: d.toISOString(),
          presence,
          motionScore: Math.round(motionScore * 1000) / 1000,
          deviceCount: presence ? Math.max(1, Math.round(p * 3 + rand())) : 0,
          signalQuality: 0.85 + rand() * 0.1,
          ...(anomaly ? { anomaly: true } : {}),
        });
      }
    }
    await this.store.insertEvents(events);
    // eslint-disable-next-line no-console
    console.log(`[sensor-sim] backfilled ${events.length} events (7 days @ 5 min)`);
  }
}
