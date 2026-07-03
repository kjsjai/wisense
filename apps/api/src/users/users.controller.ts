import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { createUserSchema, updateUserSchema, type UserRecord } from "@wisense/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { RequirePermission } from "../auth/roles.decorator";
import { toPublicUser } from "../auth/auth.service";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";
import { zodBody } from "../common/zod.pipe";

/** Admin-only user management (RBAC: users.manage). */
@Controller("users")
@UseGuards(JwtAuthGuard, RolesGuard)
@RequirePermission("users.manage")
export class UsersController {
  constructor(@Inject(DATA_STORE) private readonly store: DataStore) {}

  @Get()
  async list(
    @Query("page") page = "1",
    @Query("pageSize") pageSize = "20",
    @Query("sort") sort = "-createdAt",
  ) {
    const result = await this.store.listUsers({
      page: Number(page),
      pageSize: Number(pageSize),
      sort,
    });
    return {
      data: result.data.map(toPublicUser),
      meta: { page: Number(page), pageSize: Number(pageSize), total: result.total },
    };
  }

  @Post()
  async create(@Req() req: AuthedRequest, @Body() body: unknown) {
    const dto = zodBody(createUserSchema, body);
    if (await this.store.findUserByEmail(dto.email)) {
      throw new ConflictException("A user with this email already exists");
    }
    const now = new Date().toISOString();
    const user: UserRecord = {
      id: `u_${randomUUID().slice(0, 8)}`,
      email: dto.email,
      name: dto.name,
      role: dto.role,
      status: "active",
      passwordHash: await bcrypt.hash(dto.password, 10),
      themePref: "light",
      createdAt: now,
      updatedAt: now,
    };
    await this.store.createUser(user);
    await this.audit(req, "user.create", user.id, `${user.email} (${user.role})`);
    return toPublicUser(user);
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    const user = await this.store.findUserById(id);
    if (!user) throw new NotFoundException("User not found");
    return toPublicUser(user);
  }

  @Patch(":id")
  async update(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: unknown) {
    const dto = zodBody(updateUserSchema, body);
    const existing = await this.store.findUserById(id);
    if (!existing) throw new NotFoundException("User not found");

    const demoting = dto.role && dto.role !== "admin" && existing.role === "admin";
    const disabling = dto.status === "disabled" && existing.status === "active";
    if ((demoting || disabling) && (await this.isLastActiveAdmin(id))) {
      throw new BadRequestException({
        error: { code: "VALIDATION", message: "Cannot demote or disable the last active admin" },
      });
    }
    if (disabling && id === req.auth.sub) {
      throw new BadRequestException({
        error: { code: "VALIDATION", message: "You cannot disable your own account" },
      });
    }

    const updated = await this.store.updateUser(id, dto);
    if (disabling) await this.store.revokeAllSessionsForUser(id);
    if (dto.role && dto.role !== existing.role) {
      await this.audit(req, "user.role.change", id, `${existing.role} -> ${dto.role}`);
    }
    if (dto.status && dto.status !== existing.status) {
      await this.audit(req, dto.status === "disabled" ? "user.disable" : "user.enable", id);
    }
    return toPublicUser(updated);
  }

  @Delete(":id")
  async remove(@Req() req: AuthedRequest, @Param("id") id: string) {
    if (id === req.auth.sub) {
      throw new BadRequestException({
        error: { code: "VALIDATION", message: "You cannot delete your own account" },
      });
    }
    const existing = await this.store.findUserById(id);
    if (!existing) throw new NotFoundException("User not found");
    if (existing.role === "admin" && (await this.isLastActiveAdmin(id))) {
      throw new BadRequestException({
        error: { code: "VALIDATION", message: "Cannot delete the last active admin" },
      });
    }
    await this.store.revokeAllSessionsForUser(id);
    await this.store.deleteUser(id);
    await this.audit(req, "user.delete", id, existing.email);
    return { ok: true };
  }

  private async isLastActiveAdmin(id: string): Promise<boolean> {
    const users = await this.store.listUsers({ page: 1, pageSize: 10_000 });
    const admins = users.data.filter((u) => u.role === "admin" && u.status === "active");
    return admins.length === 1 && admins[0].id === id;
  }

  private async audit(req: AuthedRequest, action: string, target?: string, detail?: string) {
    await this.store.appendAudit({
      id: `a_${randomUUID().slice(0, 8)}`,
      ts: new Date().toISOString(),
      actorId: req.auth.sub,
      action,
      target,
      detail,
    });
  }
}
