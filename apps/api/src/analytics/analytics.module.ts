import { Module } from "@nestjs/common";
import { env } from "../config/env";
import { AuthModule } from "../auth/auth.module";
import { AnalyticsController } from "./analytics.controller";
import { ANALYTICS_PROVIDER } from "./analytics.provider";
import { MockAnalyticsProvider } from "./mock-analytics.provider";
import { HttpAnalyticsProvider } from "./http-analytics.provider";

@Module({
  imports: [AuthModule],
  controllers: [AnalyticsController],
  providers: [
    MockAnalyticsProvider,
    {
      provide: ANALYTICS_PROVIDER,
      useClass:
        env.AI_MODE === "http" ? HttpAnalyticsProvider : MockAnalyticsProvider,
    },
  ],
  exports: [ANALYTICS_PROVIDER],
})
export class AnalyticsModule {}
