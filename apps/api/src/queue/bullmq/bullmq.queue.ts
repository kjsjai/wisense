import type {
  JobHandler,
  JobName,
  JobPayloads,
  QueueService,
} from "../queue.interface";

/**
 * VPS-ONLY queue (QUEUE_MODE=bullmq) — Redis-backed via BullMQ.
 *
 * Only loaded via dynamic import in queue.module.ts; `bullmq`/`ioredis`
 * are installed in the Docker image, never locally.
 *
 * TODO(impl):
 *  - Queues: "reports" (concurrency 2, attempts 3, exponential backoff)
 *    and "maintenance" (repeatable/cron for retention cleanup).
 *  - In the API process this class only ENQUEUES; Workers are created in
 *    worker.ts (separate container) using the same registered handlers.
 *  - Mirror job status to Report.status so the UI polls the API, not Redis.
 */
export class BullMqQueue implements QueueService {
  register<N extends JobName>(_name: N, _handler: JobHandler<N>): void {
    throw new Error("BullMqQueue not implemented yet (VPS milestone)");
  }

  async enqueue<N extends JobName>(
    _name: N,
    _payload: JobPayloads[N],
  ): Promise<void> {
    throw new Error("BullMqQueue not implemented yet (VPS milestone)");
  }

  schedule(_name: JobName, _everyMs: number): void {
    throw new Error("BullMqQueue not implemented yet (VPS milestone)");
  }
}
