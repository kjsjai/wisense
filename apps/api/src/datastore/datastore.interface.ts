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

export interface ListQuery {
  page?: number;
  pageSize?: number;
  /** e.g. "-createdAt" (descending) or "name" (ascending). */
  sort?: string;
}

export interface EventQuery extends ListQuery {
  zoneId?: string;
  sensorId?: string;
  from?: string;
  to?: string;
  deviceType?: string;
}

export interface PagedResult<T> {
  data: T[];
  total: number;
}

/**
 * The persistence boundary of the whole system.
 *
 * Implementations:
 *  - JsonFileStore  (DATA_MODE=mock, default local) — /mocks seeds -> .data/
 *  - SqliteStore    (DATA_MODE=sqlite, optional local)
 *  - PrismaStore    (DATA_MODE=prisma, VPS ONLY — PostgreSQL 18)
 *
 * Rules:
 *  - Business services depend ONLY on this interface (inject via DATA_STORE).
 *  - No implementation detail (SQL, file paths, Prisma types) may leak out.
 *  - The contract test suite in test/ must pass for every implementation.
 */
export interface DataStore {
  init(): Promise<void>;

  // Users & sessions
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  listUsers(q: ListQuery): Promise<PagedResult<UserRecord>>;
  createUser(user: UserRecord): Promise<UserRecord>;
  updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord>;
  deleteUser(id: string): Promise<void>;

  createSession(session: Session): Promise<Session>;
  findSessionByTokenHash(hash: string): Promise<Session | null>;
  revokeSession(id: string): Promise<void>;
  revokeAllSessionsForUser(userId: string): Promise<void>;

  // Sensing topology & events
  listSites(): Promise<Site[]>;
  listZones(): Promise<Zone[]>;
  listSensors(): Promise<SensorNode[]>;
  insertEvents(events: SensingEvent[]): Promise<void>;
  queryEvents(q: EventQuery): Promise<PagedResult<SensingEvent>>;
  deleteEventsBefore(cutoffIso: string): Promise<number>;

  // Reports
  listReports(q: ListQuery): Promise<PagedResult<Report>>;
  getReport(id: string): Promise<Report | null>;
  createReport(report: Report): Promise<Report>;
  updateReport(id: string, patch: Partial<Report>): Promise<Report>;
  deleteReport(id: string): Promise<void>;
  /** CSV payload is stored out-of-row (file locally, column/object storage on VPS). */
  saveReportCsv(id: string, csv: string): Promise<void>;
  getReportCsv(id: string): Promise<string | null>;

  // System config & audit
  getConfig(): Promise<SystemConfig>;
  setConfig(config: SystemConfig): Promise<SystemConfig>;
  appendAudit(entry: AuditLogEntry): Promise<void>;
  listAudit(q: ListQuery): Promise<PagedResult<AuditLogEntry>>;
}

/** Nest injection token for the active DataStore implementation. */
export const DATA_STORE = Symbol("DATA_STORE");
