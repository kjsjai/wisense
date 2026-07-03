import type {
  JobHandler,
  JobName,
  JobPayloads,
  QueueService,
} from "../queue.interface";

/**
 * LOCAL DEV queue (QUEUE_MODE=memory): runs jobs on the API's own event
 * loop. A small artificial delay (~2 s) keeps the UI's queued/running
 * status transitions observable, matching VPS behavior closely enough
 * for frontend development.
 */
export class InProcessQueue implements QueueService {
  private handlers = new Map<JobName, JobHandler>();

  register<N extends JobName>(name: N, handler: JobHandler<N>): void {
    this.handlers.set(name, handler as JobHandler);
  }

  async enqueue<N extends JobName>(
    name: N,
    payload: JobPayloads[N],
  ): Promise<void> {
    const handler = this.handlers.get(name);
    if (!handler) throw new Error(`no handler registered for job "${name}"`);
    // Fire-and-forget with artificial latency; errors are logged, not thrown
    // to the enqueuer (mirrors BullMQ semantics).
    setTimeout(() => {
      handler(payload).catch((err) =>
        // eslint-disable-next-line no-console
        console.error(`[queue:memory] job "${name}" failed:`, err),
      );
    }, 2_000);
  }

  schedule(name: JobName, everyMs: number): void {
    setInterval(() => {
      this.enqueue(name, {} as JobPayloads[typeof name]).catch(() => undefined);
    }, everyMs);
  }
}
