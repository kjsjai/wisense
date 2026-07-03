import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { ModelInfo, TrainingConfig, TrainingJob } from "@wisense/shared";

/**
 * Mock training engine: jobs progress on a timer (~8 s to completion) and
 * completed jobs publish a model into the in-memory model library.
 */
@Injectable()
export class TrainingService {
  private jobs = new Map<string, TrainingJob>();
  private models: ModelInfo[] = [];

  listJobs(): TrainingJob[] {
    return [...this.jobs.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  listModels(): ModelInfo[] {
    return this.models;
  }

  startTraining(config: TrainingConfig): TrainingJob {
    const job: TrainingJob = {
      id: `tj_${randomUUID().slice(0, 8)}`,
      status: "training",
      config,
      progressPct: 0,
      currentEpoch: 0,
      loss: null,
      startedAt: new Date().toISOString(),
    };
    this.jobs.set(job.id, job);

    const tick = setInterval(() => {
      const j = this.jobs.get(job.id);
      if (!j || j.status !== "training") return clearInterval(tick);
      j.progressPct = Math.min(100, j.progressPct + 12 + Math.random() * 8);
      j.currentEpoch = Math.round((j.progressPct / 100) * j.config.epochs);
      j.loss = Math.round((1.2 * Math.exp(-j.progressPct / 35) + 0.05) * 1000) / 1000;
      if (j.progressPct >= 100) {
        j.status = "completed";
        j.finishedAt = new Date().toISOString();
        this.models.unshift({
          id: `m_${randomUUID().slice(0, 6)}`,
          name: `pose-model-${this.models.length + 1}.rvf`,
          sizeKb: 850 + Math.floor(Math.random() * 400),
          createdAt: j.finishedAt,
          metric: `PCK@20 ${(60 + Math.random() * 15).toFixed(1)}%`,
        });
        clearInterval(tick);
      }
    }, 1000);

    return job;
  }

  getJob(id: string): TrainingJob {
    const job = this.jobs.get(id);
    if (!job) throw new NotFoundException(`Training job ${id} not found`);
    return job;
  }
}
