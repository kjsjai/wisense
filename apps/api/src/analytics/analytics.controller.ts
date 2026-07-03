import { Controller, Get, Inject, Query, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { RequirePermission } from "../auth/roles.decorator";
import {
  ANALYTICS_PROVIDER,
  type AnalyticsProvider,
} from "./analytics.provider";

@Controller("analytics")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnalyticsController {
  constructor(
    @Inject(ANALYTICS_PROVIDER) private readonly analytics: AnalyticsProvider,
  ) {}

  @Get("summary")
  @RequirePermission("analytics.view")
  summary() {
    return this.analytics.summary();
  }

  @Get("activity")
  @RequirePermission("analytics.view")
  activity(
    @Query("zoneId") zoneId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("bucket") bucket: "minute" | "hour" | "day" = "hour",
  ) {
    return this.analytics.activity({ zoneId, from, to, bucket });
  }

  @Get("occupancy")
  @RequirePermission("analytics.view")
  occupancy(
    @Query("zoneId") zoneId: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ) {
    return this.analytics.occupancy(zoneId, from, to);
  }

  @Get("anomalies")
  @RequirePermission("analytics.advanced")
  anomalies(@Query("from") from?: string, @Query("to") to?: string) {
    return this.analytics.anomalies(from, to);
  }
}
