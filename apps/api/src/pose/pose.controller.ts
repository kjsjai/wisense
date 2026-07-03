import { Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { RequirePermission } from "../auth/roles.decorator";
import { PoseService } from "./pose.service";

@Controller("pose")
@UseGuards(JwtAuthGuard, RolesGuard)
export class PoseController {
  constructor(private readonly pose: PoseService) {}

  @Get("live")
  @RequirePermission("dashboard.view")
  live() {
    return this.pose.liveFrame();
  }

  @Post("start")
  @RequirePermission("analytics.view")
  start() {
    this.pose.start();
    return { running: true };
  }

  @Post("stop")
  @RequirePermission("analytics.view")
  stop() {
    this.pose.stop();
    return { running: false };
  }

  @Get("performance")
  @RequirePermission("analytics.view")
  performance() {
    return this.pose.performance();
  }

  @Get("fusion")
  @RequirePermission("analytics.view")
  fusion(@Query("mode") mode: "dual" | "csi-only" = "dual") {
    return this.pose.fusion(mode === "csi-only" ? "csi-only" : "dual");
  }
}
