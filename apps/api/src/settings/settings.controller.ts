import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { systemConfigSchema, wifiCredentialsSchema } from "@wisense/shared";
import { WifiProvisioningService } from "./wifi-provisioning.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { RequirePermission } from "../auth/roles.decorator";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";
import { zodBody } from "../common/zod.pipe";

@Controller("settings")
@UseGuards(JwtAuthGuard, RolesGuard)
export class SettingsController {
  constructor(
    @Inject(DATA_STORE) private readonly store: DataStore,
    private readonly wifi: WifiProvisioningService,
  ) {}

  // ---- Wi-Fi provisioning (Arduino Nano ESP32) ----

  @Get("wifi")
  @RequirePermission("settings.manage")
  wifiStatus() {
    return this.wifi.status();
  }

  @Put("wifi")
  @RequirePermission("settings.manage")
  saveWifi(@Body() body: unknown) {
    const dto = zodBody(wifiCredentialsSchema, body);
    // TODO(impl): audit-log the change (never log the password itself).
    return this.wifi.saveCredentials(dto.ssid, dto.password);
  }

  @Post("wifi/connect")
  @RequirePermission("settings.manage")
  connectWifi() {
    return this.wifi.connect();
  }

  @Post("wifi/disconnect")
  @RequirePermission("settings.manage")
  disconnectWifi() {
    return this.wifi.disconnect();
  }

  @Get("config")
  @RequirePermission("settings.manage")
  getConfig() {
    return this.store.getConfig();
  }

  @Put("config")
  @RequirePermission("settings.manage")
  setConfig(@Body() body: unknown) {
    const dto = zodBody(systemConfigSchema, body);
    // TODO(impl): audit log the change with before/after diff.
    return this.store.setConfig(dto);
  }

  @Get("audit-log")
  @RequirePermission("audit.view")
  async audit(
    @Query("page") page = "1",
    @Query("pageSize") pageSize = "50",
  ) {
    const result = await this.store.listAudit({
      page: Number(page),
      pageSize: Number(pageSize),
    });
    return {
      data: result.data,
      meta: { page: Number(page), pageSize: Number(pageSize), total: result.total },
    };
  }
}
