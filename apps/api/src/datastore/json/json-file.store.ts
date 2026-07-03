import * as fs from "node:fs";
import * as path from "node:path";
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

/** Cap the persisted event log (~10 days at current rates). */
const MAX_EVENTS = 150_000;
const PERSIST_DEBOUNCE_MS = 500;

/**
 * LOCAL DEV DataStore (DATA_MODE=mock).
 *
 * Seeds from <repo>/mocks/*.json on first boot, holds everything in memory,
 * and persists each mutated collection to <repo>/.data/ with a debounced
 * atomic write (tmp file + rename). Sessions persist too, so logins survive
 * API restarts. `npm run reset:data` deletes .data/ -> pristine seeds.
 */
export class JsonFileStore implements DataStore {
  private readonly repoRoot = path.resolve(__dirname, "../../../../..");
  private readonly seedDir: string;
  private readonly dataDir: string;

  /** Paths are injectable so tests can run against a temp directory. */
  constructor(opts?: { seedDir?: string; dataDir?: string }) {
    this.seedDir = opts?.seedDir ?? path.join(this.repoRoot, "mocks");
    this.dataDir = opts?.dataDir ?? path.join(this.repoRoot, ".data");
  }

  private users = new Map<string, UserRecord>();
  private sessions = new Map<string, Session>();
  private sites: Site[] = [];
  private zones: Zone[] = [];
  private sensors: SensorNode[] = [];
  private events: SensingEvent[] = [];
  private reports = new Map<string, Report>();
  private reportCsv = new Map<string, string>();
  private audit: AuditLogEntry[] = [];
  private config: SystemConfig = {
    eventRetentionDays: 90,
    detectionSensitivity: 0.5,
    aiServiceEnabled: false,
  };

  private persistTimers = new Map<string, ReturnType<typeof setTimeout>>();

  async init(): Promise<void> {
    fs.mkdirSync(this.dataDir, { recursive: true });

    const users = this.loadCollection<UserRecord[]>("users.json") ?? [];
    users.forEach((u) => this.users.set(u.id, u));

    // Topology is seed-only (not mutated at runtime).
    const topo = this.loadSeed<{ sites: Site[]; zones: Zone[]; sensors: SensorNode[] }>(
      "sensors.json",
    );
    if (topo) {
      this.sites = topo.sites;
      this.zones = topo.zones;
      this.sensors = topo.sensors;
    }

    const reports = this.loadCollection<Report[]>("reports.json") ?? [];
    reports.forEach((r) => this.reports.set(r.id, r));

    // .data-only collections (no seeds).
    const sessions = this.loadData<Session[]>("sessions.json") ?? [];
    sessions.forEach((s) => this.sessions.set(s.id, s));
    this.events = this.loadData<SensingEvent[]>("events.json") ?? [];
    this.audit = this.loadData<AuditLogEntry[]>("audit.json") ?? [];
    const csv = this.loadData<Record<string, string>>("report-csv.json") ?? {};
    Object.entries(csv).forEach(([k, v]) => this.reportCsv.set(k, v));
    const config = this.loadData<SystemConfig>("config.json");
    if (config) this.config = config;
  }

  /** Prefer .data/ (mutated state) over /mocks (pristine seeds). */
  private loadCollection<T>(file: string): T | null {
    return this.loadData<T>(file) ?? this.loadSeed<T>(file);
  }

  private loadData<T>(file: string): T | null {
    return this.readJson<T>(path.join(this.dataDir, file));
  }

  private loadSeed<T>(file: string): T | null {
    return this.readJson<T>(path.join(this.seedDir, file));
  }

  private readJson<T>(p: string): T | null {
    try {
      if (!fs.existsSync(p)) return null;
      return JSON.parse(fs.readFileSync(p, "utf-8")) as T;
    } catch {
      return null; // corrupt file -> fall back
    }
  }

  /** Debounced atomic write per collection. */
  private persist(file: string, snapshot: () => unknown): void {
    const existing = this.persistTimers.get(file);
    if (existing) clearTimeout(existing);
    this.persistTimers.set(
      file,
      setTimeout(() => {
        this.persistTimers.delete(file);
        try {
          const target = path.join(this.dataDir, file);
          const tmp = `${target}.tmp`;
          fs.writeFileSync(tmp, JSON.stringify(snapshot()));
          fs.renameSync(tmp, target);
        } catch (err) {
          // eslint-disable-next-line no-console
          console.error(`[datastore] persist ${file} failed:`, err);
        }
      }, PERSIST_DEBOUNCE_MS),
    );
  }

  private persistUsers = () => this.persist("users.json", () => [...this.users.values()]);
  private persistSessions = () => this.persist("sessions.json", () => [...this.sessions.values()]);
  private persistReports = () => this.persist("reports.json", () => [...this.reports.values()]);
  private persistCsv = () =>
    this.persist("report-csv.json", () => Object.fromEntries(this.reportCsv));
  private persistEvents = () => this.persist("events.json", () => this.events);
  private persistAudit = () => this.persist("audit.json", () => this.audit.slice(-5000));
  private persistConfig = () => this.persist("config.json", () => this.config);

  // ---- Users & sessions ----

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === email.toLowerCase()) return u;
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async listUsers(q: ListQuery): Promise<PagedResult<UserRecord>> {
    const data = sortBy([...this.users.values()], q.sort ?? "-createdAt");
    return paginate(data, q);
  }

  async createUser(user: UserRecord): Promise<UserRecord> {
    this.users.set(user.id, user);
    this.persistUsers();
    return user;
  }

  async updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord> {
    const existing = this.users.get(id);
    if (!existing) throw new Error(`user ${id} not found`);
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    this.users.set(id, updated);
    this.persistUsers();
    return updated;
  }

  async deleteUser(id: string): Promise<void> {
    this.users.delete(id);
    this.persistUsers();
  }

  async createSession(session: Session): Promise<Session> {
    this.sessions.set(session.id, session);
    this.pruneSessions();
    this.persistSessions();
    return session;
  }

  async findSessionByTokenHash(hash: string): Promise<Session | null> {
    for (const s of this.sessions.values()) {
      if (s.refreshTokenHash === hash && !s.revokedAt) return s;
    }
    return null;
  }

  async revokeSession(id: string): Promise<void> {
    const s = this.sessions.get(id);
    if (s) {
      s.revokedAt = new Date().toISOString();
      this.persistSessions();
    }
  }

  async revokeAllSessionsForUser(userId: string): Promise<void> {
    for (const s of this.sessions.values()) {
      if (s.userId === userId) s.revokedAt = new Date().toISOString();
    }
    this.persistSessions();
  }

  private pruneSessions(): void {
    const now = new Date().toISOString();
    for (const [id, s] of this.sessions) {
      if (s.revokedAt || s.expiresAt < now) this.sessions.delete(id);
    }
  }

  // ---- Sensing ----

  async listSites(): Promise<Site[]> {
    return this.sites;
  }

  async listZones(): Promise<Zone[]> {
    return this.zones;
  }

  async listSensors(): Promise<SensorNode[]> {
    return this.sensors;
  }

  async insertEvents(events: SensingEvent[]): Promise<void> {
    this.events.push(...events);
    if (this.events.length > MAX_EVENTS) {
      this.events.splice(0, this.events.length - MAX_EVENTS);
    }
    this.persistEvents();
  }

  async queryEvents(q: EventQuery): Promise<PagedResult<SensingEvent>> {
    let data = this.events;
    if (q.zoneId) data = data.filter((e) => e.zoneId === q.zoneId);
    if (q.sensorId) data = data.filter((e) => e.sensorId === q.sensorId);
    if (q.from) data = data.filter((e) => e.ts >= q.from!);
    if (q.to) data = data.filter((e) => e.ts <= q.to!);
    if (q.deviceType) {
      const ids = new Set(
        this.sensors.filter((s) => s.deviceType === q.deviceType).map((s) => s.id),
      );
      data = data.filter((e) => ids.has(e.sensorId));
    }
    return paginate(data, q); // events are naturally time-ordered
  }

  async deleteEventsBefore(cutoffIso: string): Promise<number> {
    const before = this.events.length;
    this.events = this.events.filter((e) => e.ts >= cutoffIso);
    if (this.events.length !== before) this.persistEvents();
    return before - this.events.length;
  }

  // ---- Reports ----

  async listReports(q: ListQuery): Promise<PagedResult<Report>> {
    const data = sortBy([...this.reports.values()], q.sort ?? "-createdAt");
    return paginate(data, q);
  }

  async getReport(id: string): Promise<Report | null> {
    return this.reports.get(id) ?? null;
  }

  async createReport(report: Report): Promise<Report> {
    this.reports.set(report.id, report);
    this.persistReports();
    return report;
  }

  async updateReport(id: string, patch: Partial<Report>): Promise<Report> {
    const existing = this.reports.get(id);
    if (!existing) throw new Error(`report ${id} not found`);
    const updated = { ...existing, ...patch };
    this.reports.set(id, updated);
    this.persistReports();
    return updated;
  }

  async deleteReport(id: string): Promise<void> {
    this.reports.delete(id);
    this.reportCsv.delete(id);
    this.persistReports();
    this.persistCsv();
  }

  async saveReportCsv(id: string, csv: string): Promise<void> {
    this.reportCsv.set(id, csv);
    this.persistCsv();
  }

  async getReportCsv(id: string): Promise<string | null> {
    return this.reportCsv.get(id) ?? null;
  }

  // ---- Config & audit ----

  async getConfig(): Promise<SystemConfig> {
    return this.config;
  }

  async setConfig(config: SystemConfig): Promise<SystemConfig> {
    this.config = config;
    this.persistConfig();
    return config;
  }

  async appendAudit(entry: AuditLogEntry): Promise<void> {
    this.audit.push(entry);
    this.persistAudit();
  }

  async listAudit(q: ListQuery): Promise<PagedResult<AuditLogEntry>> {
    return paginate([...this.audit].reverse(), q);
  }
}

// ---- query helpers ----

function sortBy<T>(data: T[], sort: string): T[] {
  const desc = sort.startsWith("-");
  const key = desc ? sort.slice(1) : sort;
  return [...data].sort((a, b) => {
    const av = String((a as Record<string, unknown>)[key] ?? "");
    const bv = String((b as Record<string, unknown>)[key] ?? "");
    return desc ? bv.localeCompare(av) : av.localeCompare(bv);
  });
}

function paginate<T>(data: T[], q: ListQuery): PagedResult<T> {
  const page = q.page ?? 1;
  const pageSize = q.pageSize ?? 50;
  return {
    data: data.slice((page - 1) * pageSize, page * pageSize),
    total: data.length,
  };
}
