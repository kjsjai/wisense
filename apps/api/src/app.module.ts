import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { SensingModule } from "./sensing/sensing.module";
import { AnalyticsModule } from "./analytics/analytics.module";
import { ReportsModule } from "./reports/reports.module";
import { SettingsModule } from "./settings/settings.module";
import { DataStoreModule } from "./datastore/datastore.module";
import { QueueModule } from "./queue/queue.module";
import { SystemModule } from "./system/system.module";
import { HardwareModule } from "./hardware/hardware.module";
import { PoseModule } from "./pose/pose.module";
import { TrainingModule } from "./training/training.module";

@Module({
  imports: [
    ScheduleModule.forRoot(),
    // Infrastructure (mode-selected at bootstrap — see each module).
    DataStoreModule,
    QueueModule,
    // Feature modules.
    AuthModule,
    UsersModule,
    SensingModule,
    AnalyticsModule,
    ReportsModule,
    SettingsModule,
    // Sensing-lab modules (mock-backed, modeled on the WiFi DensePose UI).
    SystemModule,
    HardwareModule,
    PoseModule,
    TrainingModule,
  ],
})
export class AppModule {}
