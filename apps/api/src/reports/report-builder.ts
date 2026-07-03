import type { Report, ReportFilters, ReportType, SensingEvent } from "@wisense/shared";

export interface BuiltReport {
  summary: Record<string, unknown>;
  csv: string;
}

/**
 * Report aggregation over SensingEvents — one builder per report type.
 * Pure functions: same aggregation runs in-process locally and inside the
 * BullMQ worker on the VPS.
 */
export function buildReport(
  type: ReportType,
  filters: ReportFilters,
  events: SensingEvent[],
  zoneNames: Map<string, string>,
): BuiltReport {
  switch (type) {
    case "occupancy-summary":
      return occupancySummary(events, zoneNames);
    case "activity-trend":
      return activityTrend(events, zoneNames);
    case "presence-audit":
      return presenceAudit(events, filters, zoneNames);
  }
}

/** Filter events to a report's hours window (e.g. 20:00–06:00, may wrap midnight). */
export function inHoursWindow(ts: string, hours?: ReportFilters["hours"]): boolean {
  if (!hours) return true;
  const d = new Date(ts);
  const mins = d.getHours() * 60 + d.getMinutes();
  const [fh, fm] = hours.from.split(":").map(Number);
  const [th, tm] = hours.to.split(":").map(Number);
  const from = fh * 60 + fm;
  const to = th * 60 + tm;
  return from <= to ? mins >= from && mins <= to : mins >= from || mins <= to;
}

// ---- occupancy-summary ----

function occupancySummary(events: SensingEvent[], zoneNames: Map<string, string>): BuiltReport {
  const byDay = groupBy(events, (e) => e.ts.slice(0, 10));
  const rows: string[][] = [["date", "avg_occupancy", "peak_occupancy", "presence_hours", "detections"]];
  let peakOccupancy = 0;
  let peakHour = "-";
  let presenceHoursTotal = 0;
  const hourOcc = new Map<number, { sum: number; n: number }>();

  for (const [day, dayEvents] of [...byDay.entries()].sort()) {
    const present = dayEvents.filter((e) => e.presence);
    const avgOcc = avg(dayEvents.map((e) => e.deviceCount));
    const peak = Math.max(0, ...dayEvents.map((e) => e.deviceCount));
    // presence hours: share of events with presence x hours covered that day
    const spanHours = daySpanHours(dayEvents);
    const presenceHours = spanHours * (dayEvents.length ? present.length / dayEvents.length : 0);
    presenceHoursTotal += presenceHours;
    peakOccupancy = Math.max(peakOccupancy, peak);
    rows.push([day, avgOcc.toFixed(2), String(peak), presenceHours.toFixed(1), String(present.length)]);
    for (const e of dayEvents) {
      const h = new Date(e.ts).getHours();
      const b = hourOcc.get(h) ?? { sum: 0, n: 0 };
      b.sum += e.deviceCount;
      b.n += 1;
      hourOcc.set(h, b);
    }
  }
  let best = -1;
  for (const [h, b] of hourOcc) {
    const a = b.sum / b.n;
    if (a > best) {
      best = a;
      peakHour = `${String(h).padStart(2, "0")}:00`;
    }
  }
  const days = Math.max(1, byDay.size);
  return {
    summary: {
      zones: [...new Set(events.map((e) => zoneNames.get(e.zoneId) ?? e.zoneId))],
      avgOccupancy: round2(avg(events.map((e) => e.deviceCount))),
      peakOccupancy,
      peakHour,
      presenceHoursPerDay: round2(presenceHoursTotal / days),
      anomalies: events.filter((e) => e.anomaly).length,
      eventCount: events.length,
    },
    csv: toCsv(rows),
  };
}

// ---- activity-trend ----

function activityTrend(events: SensingEvent[], zoneNames: Map<string, string>): BuiltReport {
  const byDay = groupBy(events, (e) => e.ts.slice(0, 10));
  const rows: string[][] = [["date", "avg_motion_score", "avg_occupancy", "detections"]];
  let busiestDay = "-";
  let quietestDay = "-";
  let maxMotion = -1;
  let minMotion = Number.POSITIVE_INFINITY;
  const dailyMotion: number[] = [];

  for (const [day, dayEvents] of [...byDay.entries()].sort()) {
    const m = avg(dayEvents.map((e) => e.motionScore));
    dailyMotion.push(m);
    if (m > maxMotion) {
      maxMotion = m;
      busiestDay = day;
    }
    if (m < minMotion) {
      minMotion = m;
      quietestDay = day;
    }
    rows.push([
      day,
      m.toFixed(3),
      avg(dayEvents.map((e) => e.deviceCount)).toFixed(2),
      String(dayEvents.filter((e) => e.presence).length),
    ]);
  }
  // Trend: compare mean of second half vs first half of days (±15%).
  const half = Math.floor(dailyMotion.length / 2);
  const first = avg(dailyMotion.slice(0, half));
  const second = avg(dailyMotion.slice(half));
  const trend = second > first * 1.15 ? "rising" : second < first * 0.85 ? "falling" : "stable";

  return {
    summary: {
      zones: [...new Set(events.map((e) => zoneNames.get(e.zoneId) ?? e.zoneId))],
      avgMotionScore: round3(avg(events.map((e) => e.motionScore))),
      busiestDay,
      quietestDay,
      trend,
      anomalies: events.filter((e) => e.anomaly).length,
      eventCount: events.length,
    },
    csv: toCsv(rows),
  };
}

// ---- presence-audit ----

function presenceAudit(
  events: SensingEvent[],
  filters: ReportFilters,
  zoneNames: Map<string, string>,
): BuiltReport {
  const inWindow = events.filter((e) => inHoursWindow(e.ts, filters.hours));
  const detections = inWindow.filter((e) => e.presence);
  const flagged = detections.filter((e) => e.anomaly);

  // Merge consecutive detections (<10 min apart, same zone) into windows.
  const rows: string[][] = [["zone", "window_start", "window_end", "peak_motion", "flagged"]];
  const byZone = groupBy(detections, (e) => e.zoneId);
  let windows = 0;
  for (const [zoneId, zEvents] of byZone) {
    const sorted = [...zEvents].sort((a, b) => a.ts.localeCompare(b.ts));
    let start: SensingEvent | null = null;
    let last: SensingEvent | null = null;
    let peak = 0;
    let hasFlag = false;
    const flush = () => {
      if (start && last) {
        windows++;
        rows.push([
          zoneNames.get(zoneId) ?? zoneId,
          start.ts,
          last.ts,
          peak.toFixed(3),
          hasFlag ? "YES" : "no",
        ]);
      }
      start = null;
      last = null;
      peak = 0;
      hasFlag = false;
    };
    for (const e of sorted) {
      if (last && Date.parse(e.ts) - Date.parse(last.ts) > 10 * 60_000) flush();
      if (!start) start = e;
      last = e;
      peak = Math.max(peak, e.motionScore);
      hasFlag = hasFlag || !!e.anomaly;
    }
    flush();
  }

  return {
    summary: {
      zones: [...new Set(inWindow.map((e) => zoneNames.get(e.zoneId) ?? e.zoneId))],
      hoursWindow: filters.hours ? `${filters.hours.from}–${filters.hours.to}` : "all day",
      detections: detections.length,
      presenceWindows: windows,
      flagged: flagged.length,
      notes:
        flagged.length > 0
          ? `${flagged.length} detection(s) coincide with anomaly flags — review recommended`
          : "no flagged detections in the audit window",
    },
    csv: toCsv(rows),
  };
}

// ---- helpers ----

export function toCsv(rows: string[][]): string {
  return rows
    .map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(","))
    .join("\n");
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const arr = m.get(k) ?? [];
    arr.push(item);
    m.set(k, arr);
  }
  return m;
}

function avg(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}
function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
function daySpanHours(events: SensingEvent[]): number {
  if (events.length < 2) return 0;
  const ts = events.map((e) => Date.parse(e.ts));
  return (Math.max(...ts) - Math.min(...ts)) / 3_600_000;
}

export function filtersToEventQuery(report: Report) {
  return {
    from: `${report.filters.from}T00:00:00.000Z`,
    to: `${report.filters.to}T23:59:59.999Z`,
  };
}
