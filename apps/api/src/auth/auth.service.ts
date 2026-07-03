import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { createHash, randomUUID } from "node:crypto";
import type { User, UserRecord } from "@wisense/shared";
import { env } from "../config/env";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: User;
}

/**
 * Auth service — identical code path in local and VPS modes; only the
 * DataStore behind it differs. Refresh tokens are stored hashed (sha256)
 * and rotated on every refresh.
 */
@Injectable()
export class AuthService {
  constructor(
    @Inject(DATA_STORE) private readonly store: DataStore,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.store.findUserByEmail(email);
    if (!user || user.status !== "active") {
      throw new UnauthorizedException("Email or password is incorrect");
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException("Email or password is incorrect");
    }
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const hash = sha256(refreshToken);
    const session = await this.store.findSessionByTokenHash(hash);
    if (!session || session.expiresAt < new Date().toISOString()) {
      throw new UnauthorizedException("Invalid refresh token");
    }
    const user = await this.store.findUserById(session.userId);
    if (!user || user.status !== "active") {
      throw new UnauthorizedException("Invalid refresh token");
    }
    // Rotation: revoke the used session, issue a fresh pair.
    await this.store.revokeSession(session.id);
    return this.issueTokens(user);
  }

  async logout(refreshToken: string): Promise<void> {
    const session = await this.store.findSessionByTokenHash(sha256(refreshToken));
    if (session) await this.store.revokeSession(session.id);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.store.findUserById(userId);
    if (!user) throw new UnauthorizedException("User not found");
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) throw new UnauthorizedException("Current password is incorrect");
    await this.store.updateUser(userId, {
      passwordHash: await bcrypt.hash(newPassword, 10),
    });
    // Every other device must re-authenticate after a password change.
    await this.store.revokeAllSessionsForUser(userId);
    await this.store.appendAudit({
      id: `a_${randomUUID().slice(0, 8)}`,
      ts: new Date().toISOString(),
      actorId: userId,
      action: "auth.password.change",
    });
  }

  async updateProfile(
    userId: string,
    patch: { name?: string; themePref?: "light" | "dark" },
  ) {
    const updated = await this.store.updateUser(userId, patch);
    return toPublicUser(updated);
  }

  verifyAccessToken(token: string): JwtPayload {
    try {
      return this.jwt.verify<JwtPayload>(token, { secret: env.JWT_SECRET });
    } catch {
      throw new UnauthorizedException("Invalid or expired token");
    }
  }

  private async issueTokens(user: UserRecord): Promise<AuthResult> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    const accessToken = this.jwt.sign(payload);
    const refreshToken = randomUUID() + randomUUID();
    await this.store.createSession({
      id: randomUUID(),
      userId: user.id,
      refreshTokenHash: sha256(refreshToken),
      expiresAt: new Date(Date.now() + ttlToMs(env.REFRESH_TOKEN_TTL)).toISOString(),
      createdAt: new Date().toISOString(),
    });
    return { accessToken, refreshToken, user: toPublicUser(user) };
  }
}

export function toPublicUser(u: UserRecord): User {
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function ttlToMs(ttl: string): number {
  const m = /^(\d+)([smhd])$/.exec(ttl);
  if (!m) return 7 * 24 * 3600 * 1000;
  const n = Number(m[1]);
  return n * { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2] as "s" | "m" | "h" | "d"];
}
