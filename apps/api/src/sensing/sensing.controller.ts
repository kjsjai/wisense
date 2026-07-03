import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import {
  eventsQuerySchema,
  ingestEventSchema,
  ingestRssiSchema,
  type SensingEvent,
  type SensingLive,
  type VitalSigns,
} from "@wisense/shared";
import { z } from "zod";
import { SensingEngineService } from "./engine.service";
import { env } from "../config/env";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { RequirePermission } from "../auth/roles.decorator";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";
import { zodBody } from "../common/zod.pipe";

@Controller()
export class SensingController {
  constructor(
    @Inject(DATA_STORE) private readonly store: DataStore,
    private readonly engine: SensingEngineService,
  ) {}

  /**
   * Live-sensing feed for the Sensing + Observatory pages — computed by the
   * DSP pipeline (Hann PSD -> band powers -> rule-based classifier) ported
   * from wifi-densepose, running on the simulated RSSI stream.
   */
  @Get("sensing/live")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @RequirePermission("dashboard.view")
  live(): SensingLive {
    return this.engine.live();
  }

  /**
   * Vital signs (Observatory) — spectral peaks in the breathing
   * (0.1–0.5 Hz) and cardiac (0.8–2.0 Hz) bands with plausibility gating,
   * per the wifi-densepose-vitals extractors.
   */
  @Get("sensing/vitals")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @RequirePermission("analytics.view")
  vitals(): VitalSigns {
    return this.engine.vitals();
  }

  @Get("sensors")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @RequirePermission("dashboard.view")
  async sensors() {
    const [sensors, zones, sites] = await Promise.all([
      this.store.listSensors(),
      this.store.listZones(),
      this.store.listSites(),
    ]);
    return { sites, zones, sensors };
  }

  @Get("sensing/events")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @RequirePermission("analytics.view")
  async events(@Query() query: Record<string, string>) {
    const q = zodBody(eventsQuerySchema, query);
    const result = await this.store.queryEvents(q);
    return {
      data: result.data,
      meta: { page: q.page, pageSize: q.pageSize, total: result.total },
    };
  }

  /**
   * Raw RSSI ingestion from a hardware node (Arduino Nano ESP32 firmware).
   * API-key auth (x-api-key), not JWT — devices are not users.
   *
   * The node sends unprocessed samples; the sensing engine switches that
   * zone to live mode and runs the full DSP pipeline (features, classifier,
   * vitals) on the real signal. Works identically with no device attached —
   * any HTTP client can exercise it.
   */
  @Post("ingest/rssi")
  async ingestRssi(
    @Headers("x-api-key") apiKey: string | undefined,
    @Body() body: unknown,
  ) {
    this.checkApiKey(apiKey);
    const batch = zodBody(ingestRssiSchema, body);
    const sensor = (await this.store.listSensors()).find((s) => s.id === batch.sensorId);
    if (!sensor) throw new UnauthorizedException(`Unknown sensor "${batch.sensorId}"`);
    const ok = this.engine.ingestRssi(sensor.zoneId, batch.samples);
    return {
      accepted: ok ? batch.samples.length : 0,
      zoneId: sensor.zoneId,
      mode: "live",
    };
  }

  /** Pre-processed event ingestion (edge nodes that run their own DSP). */
  @Post("ingest/events")
  async ingest(
    @Headers("x-api-key") apiKey: string | undefined,
    @Body() body: unknown,
  ) {
    this.checkApiKey(apiKey);
    const incoming = zodBody(z.array(ingestEventSchema).max(1000), body);
    const sensors = new Map((await this.store.listSensors()).map((s) => [s.id, s]));
    const events: SensingEvent[] = [];
    for (const e of incoming) {
      const sensor = sensors.get(e.sensorId);
      if (!sensor) continue; // unknown sensors are dropped, not fatal
      events.push({
        id: `ev_in_${Date.parse(e.ts)}_${e.sensorId}`,
        sensorId: e.sensorId,
        zoneId: sensor.zoneId,
        ts: e.ts,
        presence: e.presence,
        motionScore: e.motionScore,
        deviceCount: e.deviceCount,
        signalQuality: e.signalQuality,
      });
    }
    if (events.length) await this.store.insertEvents(events);
    return { accepted: events.length, dropped: incoming.length - events.length };
  }

  private checkApiKey(apiKey: string | undefined): void {
    if (!apiKey || apiKey !== env.INGEST_API_KEY) {
      throw new UnauthorizedException("Invalid ingest API key");
    }
  }
}
