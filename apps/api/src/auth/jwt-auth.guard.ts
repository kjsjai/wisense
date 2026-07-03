import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import type { UserRecord } from "@wisense/shared";
import { AuthService, type JwtPayload } from "./auth.service";
import { DATA_STORE, type DataStore } from "../datastore/datastore.interface";

export interface AuthedRequest extends Request {
  auth: JwtPayload;
  userRecord: UserRecord;
}

/** Validates the bearer token and attaches auth payload + user record. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    @Inject(DATA_STORE) private readonly store: DataStore,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) throw new UnauthorizedException("Missing bearer token");

    const payload = this.auth.verifyAccessToken(token);
    const user = await this.store.findUserById(payload.sub);
    if (!user || user.status !== "active") {
      throw new UnauthorizedException("User no longer active");
    }
    req.auth = payload;
    req.userRecord = user;
    return true;
  }
}
