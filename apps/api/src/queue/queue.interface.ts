export type JobName = "report.generate" | "maintenance.retention";

export interface JobPayloads {
  "report.generate": { reportId: string };
  "maintenance.retention": Record<string, never>;
}

export type JobHandler<N extends JobName = JobName> = (
  payload: JobPayloads[N],
) => Promise<void>;

/**
 * The async-work boundary.
 *
 * Implementations:
 *  - InProcessQueue (QUEUE_MODE=memory, default local): executes jobs on
 *    the API's own event loop with a small artificial delay; schedules via
 *    setInterval.
 *  - BullMqQueue (QUEUE_MODE=bullmq, VPS ONLY): enqueues to Redis; the
 *    separate worker container consumes.
 *
 * Handlers are registered by the owning service (e.g., ReportsService
 * registers "report.generate") so the SAME handler code runs in both modes.
 */
export interface QueueService {
  register<N extends JobName>(name: N, handler: JobHandler<N>): void;
  enqueue<N extends JobName>(name: N, payload: JobPayloads[N]): Promise<void>;
  /** Cron-like recurring job (VPS: BullMQ repeatable; local: setInterval). */
  schedule(name: JobName, everyMs: number): void;
}

export const QUEUE_SERVICE = Symbol("QUEUE_SERVICE");
