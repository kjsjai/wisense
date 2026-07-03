import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SensingModule } from "../sensing/sensing.module";
import { HardwareController } from "./hardware.controller";
import { HardwareService } from "./hardware.service";

@Module({
  imports: [AuthModule, SensingModule],
  controllers: [HardwareController],
  providers: [HardwareService],
})
export class HardwareModule {}
