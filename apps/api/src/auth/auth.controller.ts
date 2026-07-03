import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import {
  changePasswordSchema,
  loginRequestSchema,
  updateProfileSchema,
} from "@wisense/shared";
import { env } from "../config/env";
import { AuthService, toPublicUser, type AuthResult } from "./auth.service";
import { JwtAuthGuard, type AuthedRequest } from "./jwt-auth.guard";
import { zodBody } from "../common/zod.pipe";

/**
 * Refresh tokens live in an httpOnly SameSite=Strict cookie — never in a
 * response body, never readable from JavaScript (docs/security.md §1).
 * The short-lived access token is the only credential the SPA holds, in
 * memory only.
 */
const REFRESH_COOKIE = "wisense_rt";
const COOKIE_PATH = "/api/v1/auth"; // only sent to auth endpoints

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("login")
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const dto = zodBody(loginRequestSchema, body);
    const result = await this.auth.login(dto.email, dto.password);
    return this.withRefreshCookie(res, result);
  }

  @Post("refresh")
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = readCookie(req, REFRESH_COOKIE) ?? "";
    const result = await this.auth.refresh(token);
    return this.withRefreshCookie(res, result);
  }

  @Post("logout")
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = readCookie(req, REFRESH_COOKIE);
    if (token) await this.auth.logout(token);
    res.clearCookie(REFRESH_COOKIE, { path: COOKIE_PATH });
    return { ok: true };
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  me(@Req() req: Request) {
    const user = (req as AuthedRequest).userRecord;
    return toPublicUser(user);
  }

  @Patch("me")
  @UseGuards(JwtAuthGuard)
  updateMe(@Req() req: Request, @Body() body: unknown) {
    const dto = zodBody(updateProfileSchema, body);
    return this.auth.updateProfile((req as AuthedRequest).auth.sub, dto);
  }

  @Post("change-password")
  @UseGuards(JwtAuthGuard)
  async changePassword(@Req() req: Request, @Body() body: unknown) {
    const dto = zodBody(changePasswordSchema, body);
    await this.auth.changePassword(
      (req as AuthedRequest).auth.sub,
      dto.currentPassword,
      dto.newPassword,
    );
    return { ok: true };
  }

  /** Set the rotated refresh cookie; strip the token from the body. */
  private withRefreshCookie(res: Response, result: AuthResult) {
    res.cookie(REFRESH_COOKIE, result.refreshToken, {
      httpOnly: true,
      sameSite: "strict",
      secure: env.NODE_ENV === "production",
      path: COOKIE_PATH,
      maxAge: 7 * 24 * 3600 * 1000,
    });
    return { accessToken: result.accessToken, user: result.user };
  }
}

/** Minimal cookie parsing — one cookie, no extra dependency. */
function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}
