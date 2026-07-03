import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PoseController } from "./pose.controller";
import { PoseService } from "./pose.service";

@Module({
  imports: [AuthModule],
  controllers: [PoseController],
  providers: [PoseService],
})
export class PoseModule {}
