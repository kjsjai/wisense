import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SensingController } from "./sensing.controller";
import { SensorSimulatorService } from "./simulator.service";
import { SensingEngineService } from "./engine.service";

@Module({
  imports: [AuthModule],
  controllers: [SensingController],
  providers: [SensingEngineService, SensorSimulatorService],
  exports: [SensingEngineService],
})
export class SensingModule {}
