import {
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  NotImplementedException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  Body,
} from "@nestjs/common";
import type { Response } from "express";
import { createReportSchema, hasPermission, type Role } from "@wisense/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { RequirePermission } from "../auth/roles.decorator";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";
import { zodBody } from "../common/zod.pipe";
import { ReportsService } from "./reports.service";

@Controller("reports")
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(
    @Inject(DATA_STORE) private readonly store: DataStore,
    private readonly reports: ReportsService,
  ) {}

  @Get()
  @RequirePermission("reports.view")
  async list(
    @Query("page") page = "1",
    @Query("pageSize") pageSize = "20",
    @Query("sort") sort = "-createdAt",
  ) {
    const result = await this.store.listReports({
      page: Number(page),
      pageSize: Number(pageSize),
      sort,
    });
    return {
      data: result.data,
      meta: { page: Number(page), pageSize: Number(pageSize), total: result.total },
    };
  }

  @Post()
  @HttpCode(202)
  @RequirePermission("reports.create")
  create(@Req() req: AuthedRequest, @Body() body: unknown) {
    const dto = zodBody(createReportSchema, body);
    return this.reports.create(dto.name, dto.type, dto.filters, req.auth.sub);
  }

  @Get(":id")
  @RequirePermission("reports.view")
  async get(@Param("id") id: string) {
    const report = await this.store.getReport(id);
    if (!report) throw new NotFoundException("Report not found");
    return report;
  }

  @Get(":id/export")
  @RequirePermission("reports.view")
  async export(
    @Param("id") id: string,
    @Query("format") format = "csv",
    @Res() res: Response,
  ) {
    if (format === "pdf") {
      // Documented v1 placeholder — see docs/api-spec.md.
      throw new NotImplementedException("PDF export is planned for a later release");
    }
    const csv = await this.store.getReportCsv(id);
    if (csv === null) throw new NotFoundException("Report has no export yet");
    res
      .header("Content-Type", "text/csv")
      .header("Content-Disposition", `attachment; filename="wisense-${id}.csv"`)
      .send(csv);
  }

  @Delete(":id")
  @RequirePermission("reports.delete.own")
  async remove(@Req() req: AuthedRequest, @Param("id") id: string) {
    const report = await this.store.getReport(id);
    if (!report) throw new NotFoundException("Report not found");
    const role = req.auth.role as Role;
    const isOwner = report.createdBy === req.auth.sub;
    if (!isOwner && !hasPermission(role, "reports.delete.any")) {
      throw new ForbiddenException("You can only delete your own reports");
    }
    await this.store.deleteReport(id);
    return { ok: true };
  }
}
