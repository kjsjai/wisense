import type {
  AuditLogEntry,
  Report,
  SensingEvent,
  SensorNode,
  Session,
  Site,
  SystemConfig,
  UserRecord,
  Zone,
} from "@wisense/shared";
import type {
  DataStore,
  EventQuery,
  ListQuery,
  PagedResult,
} from "../datastore.interface";

/**
 * VPS-ONLY DataStore (DATA_MODE=prisma) — Prisma 7 -> PostgreSQL 18.
 *
 * This file is ONLY loaded via dynamic import in datastore.module.ts when
 * DATA_MODE=prisma, so @prisma/client never needs to exist locally.
 * `prisma` and `@prisma/client` are installed inside the Docker image
 * (infra/docker/Dockerfile.api), where `prisma generate` and
 * `prisma migrate deploy` also run. Schema: apps/api/prisma/schema.prisma.
 *
 * TODO(impl): implement every method against PrismaClient and make the
 * contract test suite (test/datastore.contract.spec.ts) pass against a
 * Postgres service container in CI.
 */
export class PrismaStore implements DataStore {
  // private prisma!: import("@prisma/client").PrismaClient;

  async init(): Promise<void> {
    // TODO(impl):
    // const { PrismaClient } = await import("@prisma/client");
    // this.prisma = new PrismaClient();
    throw new Error("PrismaStore not implemented yet (VPS milestone)");
  }

  findUserByEmail(_email: string): Promise<UserRecord | null> { return this.todo(); }
  findUserById(_id: string): Promise<UserRecord | null> { return this.todo(); }
  listUsers(_q: ListQuery): Promise<PagedResult<UserRecord>> { return this.todo(); }
  createUser(_user: UserRecord): Promise<UserRecord> { return this.todo(); }
  updateUser(_id: string, _patch: Partial<UserRecord>): Promise<UserRecord> { return this.todo(); }
  deleteUser(_id: string): Promise<void> { return this.todo(); }
  createSession(_session: Session): Promise<Session> { return this.todo(); }
  findSessionByTokenHash(_hash: string): Promise<Session | null> { return this.todo(); }
  revokeSession(_id: string): Promise<void> { return this.todo(); }
  revokeAllSessionsForUser(_userId: string): Promise<void> { return this.todo(); }
  listSites(): Promise<Site[]> { return this.todo(); }
  listZones(): Promise<Zone[]> { return this.todo(); }
  listSensors(): Promise<SensorNode[]> { return this.todo(); }
  insertEvents(_events: SensingEvent[]): Promise<void> { return this.todo(); }
  queryEvents(_q: EventQuery): Promise<PagedResult<SensingEvent>> { return this.todo(); }
  deleteEventsBefore(_cutoffIso: string): Promise<number> { return this.todo(); }
  listReports(_q: ListQuery): Promise<PagedResult<Report>> { return this.todo(); }
  getReport(_id: string): Promise<Report | null> { return this.todo(); }
  createReport(_report: Report): Promise<Report> { return this.todo(); }
  updateReport(_id: string, _patch: Partial<Report>): Promise<Report> { return this.todo(); }
  deleteReport(_id: string): Promise<void> { return this.todo(); }
  saveReportCsv(_id: string, _csv: string): Promise<void> { return this.todo(); }
  getReportCsv(_id: string): Promise<string | null> { return this.todo(); }
  getConfig(): Promise<SystemConfig> { return this.todo(); }
  setConfig(_config: SystemConfig): Promise<SystemConfig> { return this.todo(); }
  appendAudit(_entry: AuditLogEntry): Promise<void> { return this.todo(); }
  listAudit(_q: ListQuery): Promise<PagedResult<AuditLogEntry>> { return this.todo(); }

  private todo(): never {
    throw new Error("PrismaStore not implemented yet (VPS milestone)");
  }
}
