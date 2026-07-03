import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { RequirePermission } from "../auth/roles.decorator";
import { zodBody } from "../common/zod.pipe";
import { HardwareService } from "./hardware.service";

const toggleSchema = z.object({ active: z.boolean() });

@Controller("hardware")
@UseGuards(JwtAuthGuard, RolesGuard)
export class HardwareController {
  constructor(private readonly hardware: HardwareService) {}

  @Get("config")
  @RequirePermission("dashboard.view")
  config() {
    return this.hardware.getConfig();
  }

  @Get("csi")
  @RequirePermission("dashboard.view")
  csi() {
    return this.hardware.getCsiSnapshot();
  }

  @Patch("antennas/:id")
  @RequirePermission("analytics.advanced")
  toggle(@Param("id") id: string, @Body() body: unknown) {
    const dto = zodBody(toggleSchema, body);
    return this.hardware.toggleAntenna(id.toUpperCase(), dto.active);
  }
}
