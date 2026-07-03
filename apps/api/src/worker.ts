import "reflect-metadata";

/**
 * VPS-ONLY worker entrypoint (BullMQ consumer).
 *
 * Runs as a separate container (see infra/docker/Dockerfile.worker) and
 * consumes the `reports` and `maintenance` queues from Redis. Locally this
 * file is never used — QUEUE_MODE=memory executes jobs in-process inside
 * the API.
 *
 * TODO(impl):
 *  - Create a Nest application context (no HTTP listener):
 *      const ctx = await NestFactory.createApplicationContext(WorkerModule)
 *  - Instantiate BullMQ Workers bound to ReportGenerationService and
 *    RetentionService (same classes the in-process queue calls locally).
 *  - Graceful shutdown on SIGTERM.
 */
async function main() {
  if (process.env.QUEUE_MODE !== "bullmq") {
    throw new Error(
      "worker.ts is VPS-only (QUEUE_MODE=bullmq). Local dev uses the in-process queue inside the API.",
    );
  }
  // eslint-disable-next-line no-console
  console.log("[wisense-worker] TODO: BullMQ consumers not implemented yet");
}

main();
