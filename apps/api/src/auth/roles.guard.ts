import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { hasPermission, type Permission, type Role } from "@wisense/shared";
import { PERMISSION_KEY } from "./roles.decorator";
import type { AuthedRequest } from "./jwt-auth.guard";

/** Enforces @RequirePermission against the shared RBAC matrix. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const permission = this.reflector.getAllAndOverride<Permission | undefined>(
      PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!permission) return true; // no permission metadata -> auth-only route

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const role = req.auth?.role as Role | undefined;
    if (!role || !hasPermission(role, permission)) {
      throw new ForbiddenException("Insufficient role for this action");
    }
    return true;
  }
}
