import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { RequirePermission } from "../auth/roles.decorator";
import { zodBody } from "../common/zod.pipe";
import { TrainingService } from "./training.service";

const trainingConfigSchema = z.object({
  epochs: z.number().int().min(1).max(10_000).default(100),
  batchSize: z.number().int().min(1).max(1024).default(32),
  learningRate: z.number().positive().max(1).default(0.0003),
  earlyStopPatience: z.number().int().min(1).max(500).default(15),
  baseModel: z.string().optional(),
  loraProfile: z.string().optional(),
});

@Controller("training")
@UseGuards(JwtAuthGuard, RolesGuard)
export class TrainingController {
  constructor(private readonly training: TrainingService) {}

  @Get("jobs")
  @RequirePermission("analytics.view")
  jobs() {
    return this.training.listJobs();
  }

  @Get("jobs/:id")
  @RequirePermission("analytics.view")
  job(@Param("id") id: string) {
    return this.training.getJob(id);
  }

  @Post("jobs")
  @RequirePermission("analytics.advanced")
  start(@Body() body: unknown) {
    const config = zodBody(trainingConfigSchema, body ?? {});
    return this.training.startTraining(config);
  }

  @Get("models")
  @RequirePermission("analytics.view")
  models() {
    return this.training.listModels();
  }
}
