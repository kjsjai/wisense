import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SensingModule } from "../sensing/sensing.module";
import { SystemController } from "./system.controller";

@Module({
  imports: [AuthModule, SensingModule],
  controllers: [SystemController],
})
export class SystemModule {}
