import { Global, Module } from "@nestjs/common";
import { env } from "../config/env";
import { QUEUE_SERVICE, type QueueService } from "./queue.interface";
import { InProcessQueue } from "./memory/in-process.queue";

async function createQueue(): Promise<QueueService> {
  if (env.QUEUE_MODE === "bullmq") {
    // Dynamic import: bullmq/ioredis are only installed in the VPS image.
    const { BullMqQueue } = await import("./bullmq/bullmq.queue");
    return new BullMqQueue();
  }
  return new InProcessQueue();
}

@Global()
@Module({
  providers: [{ provide: QUEUE_SERVICE, useFactory: createQueue }],
  exports: [QUEUE_SERVICE],
})
export class QueueModule {}
