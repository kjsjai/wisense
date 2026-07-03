import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Report, ReportFilters, ReportType, SensingEvent } from "@wisense/shared";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";
import { QUEUE_SERVICE, type QueueService } from "../queue/queue.interface";
import { buildReport, filtersToEventQuery } from "./report-builder";

/**
 * Report lifecycle: create (status=queued) -> enqueue "report.generate"
 * -> handler aggregates events per filters -> saveReportCsv + summary ->
 * status=completed (or failed with error).
 *
 * The SAME handler runs in both modes: in-process locally (2 s artificial
 * delay), BullMQ worker container on the VPS. Job status is always mirrored
 * to Report.status so the UI only ever polls the API.
 */
@Injectable()
export class ReportsService implements OnModuleInit {
  constructor(
    @Inject(DATA_STORE) private readonly store: DataStore,
    @Inject(QUEUE_SERVICE) private readonly queue: QueueService,
  ) {}

  onModuleInit(): void {
    this.queue.register("report.generate", ({ reportId }) =>
      this.generate(reportId),
    );
    this.queue.register("maintenance.retention", () => this.retention());
    this.queue.schedule("maintenance.retention", 6 * 3600 * 1000);
  }

  /** Delete events older than the configured retention window. */
  private async retention(): Promise<void> {
    const config = await this.store.getConfig();
    const cutoff = new Date(
      Date.now() - config.eventRetentionDays * 24 * 3600 * 1000,
    ).toISOString();
    const deleted = await this.store.deleteEventsBefore(cutoff);
    if (deleted > 0) {
      // eslint-disable-next-line no-console
      console.log(`[retention] deleted ${deleted} events older than ${cutoff}`);
    }
  }

  async create(
    name: string,
    type: ReportType,
    filters: ReportFilters,
    createdBy: string,
  ): Promise<Report> {
    const report: Report = {
      id: `r_${randomUUID().slice(0, 8)}`,
      name,
      type,
      status: "queued",
      createdBy,
      createdAt: new Date().toISOString(),
      filters,
    };
    await this.store.createReport(report);
    await this.queue.enqueue("report.generate", { reportId: report.id });
    return report;
  }

  /** Job handler — runs in-process locally, in the worker container on VPS. */
  private async generate(reportId: string): Promise<void> {
    const report = await this.store.getReport(reportId);
    if (!report) return;
    await this.store.updateReport(reportId, { status: "running" });
    try {
      // Gather events for the date range, filtered by zone + device type.
      const range = filtersToEventQuery(report);
      const zoneIds = report.filters.zoneIds?.length ? new Set(report.filters.zoneIds) : null;
      const deviceTypes = report.filters.deviceTypes?.length
        ? new Set<string>(report.filters.deviceTypes)
        : null;
      const sensors = await this.store.listSensors();
      const sensorType = new Map(sensors.map((s) => [s.id, s.deviceType as string]));
      const zones = await this.store.listZones();
      const zoneNames = new Map(zones.map((z) => [z.id, z.name]));

      const all = await this.store.queryEvents({ ...range, page: 1, pageSize: 1_000_000 });
      const events: SensingEvent[] = all.data.filter(
        (e) =>
          (!zoneIds || zoneIds.has(e.zoneId)) &&
          (!deviceTypes || deviceTypes.has(sensorType.get(e.sensorId) ?? "other")),
      );

      const built = buildReport(report.type, report.filters, events, zoneNames);
      await this.store.saveReportCsv(reportId, built.csv);
      await this.store.updateReport(reportId, {
        status: "completed",
        completedAt: new Date().toISOString(),
        summary: built.summary,
      });
    } catch (err) {
      await this.store.updateReport(reportId, {
        status: "failed",
        error: err instanceof Error ? err.message : "unknown error",
      });
    }
  }
}
