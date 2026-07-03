import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SettingsController } from "./settings.controller";
import { WifiProvisioningService } from "./wifi-provisioning.service";

@Module({
  imports: [AuthModule],
  controllers: [SettingsController],
  providers: [WifiProvisioningService],
})
export class SettingsModule {}
