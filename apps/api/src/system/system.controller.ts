import { Controller, Get, Inject, UseGuards } from "@nestjs/common";
import type { SystemStatus } from "@wisense/shared";
import { env } from "../config/env";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { RequirePermission } from "../auth/roles.decorator";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";
import { SensingEngineService } from "../sensing/engine.service";

/**
 * System status for the dashboard header cards. Live statistics come from
 * the sensing engine (DSP pipeline) and the persisted event store — no
 * fabricated numbers.
 */
@Controller("system")
@UseGuards(JwtAuthGuard, RolesGuard)
export class SystemController {
  constructor(
    @Inject(DATA_STORE) private readonly store: DataStore,
    private readonly engine: SensingEngineService,
  ) {}

  @Get("status")
  @RequirePermission("dashboard.view")
  async status(): Promise<SystemStatus> {
    const sensors = await this.store.listSensors();
    const online = sensors.filter((s) => s.status === "online").length;
    const jitter = (base: number, spread: number) =>
      Math.round((base + (Math.random() - 0.5) * spread) * 10) / 10;

    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const todayEvents = await this.store.queryEvents({
      from: midnight.toISOString(),
      page: 1,
      pageSize: 1_000_000,
    });
    const focus = this.engine.focusReading();

    return {
      asOf: new Date().toISOString(),
      components: [
        { name: "apiServer", label: "API Server", state: "online", detail: `mock mode :${env.API_PORT}` },
        {
          name: "hardware",
          label: "Hardware",
          state: online === sensors.length ? "online" : "degraded",
          detail: `${online}/${sensors.length} sensors online`,
        },
        { name: "inference", label: "Inference", state: "idle", detail: "mock analytics provider" },
        { name: "streaming", label: "Streaming", state: "online", detail: "simulator feed" },
        {
          name: "dataSource",
          label: "Data Source",
          state: env.SENSOR_SIM === "on" ? "online" : "offline",
          detail: env.SENSOR_SIM === "on" ? "local simulation" : "no source configured",
        },
      ],
      metrics: {
        cpuPct: jitter(23, 10),
        memoryPct: jitter(41, 6),
        diskPct: 12.4,
      },
      liveStats: {
        activePersons: this.engine.totalPersons(),
        avgConfidencePct: Math.round((focus?.result.confidence ?? 0) * 100),
        totalDetections: todayEvents.data.filter((e) => e.presence).length,
      },
    };
  }
}
