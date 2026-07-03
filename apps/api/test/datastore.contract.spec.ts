/**
 * DataStore CONTRACT TESTS — the guarantee that JsonFileStore (local) and
 * PrismaStore (VPS) are interchangeable.
 *
 * One shared spec function receives a factory and runs against each
 * implementation. Locally only the JSON variant runs; CI will add the
 * Prisma variant against a postgres service container once PrismaStore
 * is implemented (VPS milestone).
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Report, SensingEvent, Session, UserRecord } from "@wisense/shared";
import { JsonFileStore } from "../src/datastore/json/json-file.store";
import type { DataStore } from "../src/datastore/datastore.interface";

const SEED_DIR = path.resolve(__dirname, "../../../mocks");

function makeUser(id: string, email: string): UserRecord {
  const now = new Date().toISOString();
  return {
    id, email, name: `User ${id}`, role: "viewer", status: "active",
    passwordHash: "x", themePref: "light", createdAt: now, updatedAt: now,
  };
}

function makeEvent(id: string, zoneId: string, ts: string, presence = true): SensingEvent {
  return {
    id, sensorId: "sn_001", zoneId, ts, presence,
    motionScore: presence ? 0.4 : 0, deviceCount: presence ? 1 : 0, signalQuality: 0.9,
  };
}

function runContractTests(name: string, factory: () => Promise<DataStore>) {
  describe(`DataStore contract: ${name}`, () => {
    let store: DataStore;

    beforeAll(async () => {
      store = await factory();
    });

    it("seeds demo users from /mocks", async () => {
      const admin = await store.findUserByEmail("admin@wisense.local");
      expect(admin?.role).toBe("admin");
    });

    it("finds users case-insensitively by email", async () => {
      const admin = await store.findUserByEmail("ADMIN@WISENSE.LOCAL");
      expect(admin?.id).toBeTruthy();
    });

    it("round-trips user create / update / delete", async () => {
      const user = await store.createUser(makeUser("u_test1", "t1@wisense.local"));
      expect((await store.findUserById(user.id))?.email).toBe("t1@wisense.local");
      const updated = await store.updateUser(user.id, { role: "analyst" });
      expect(updated.role).toBe("analyst");
      expect(updated.updatedAt >= user.updatedAt).toBe(true);
      await store.deleteUser(user.id);
      expect(await store.findUserById(user.id)).toBeNull();
    });

    it("finds sessions by refresh hash and honors revocation", async () => {
      const session: Session = {
        id: "s_test1", userId: "u_01", refreshTokenHash: "hash_abc",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        createdAt: new Date().toISOString(),
      };
      await store.createSession(session);
      expect((await store.findSessionByTokenHash("hash_abc"))?.id).toBe("s_test1");
      await store.revokeSession("s_test1");
      expect(await store.findSessionByTokenHash("hash_abc")).toBeNull();
    });

    it("revokes all sessions for a user", async () => {
      const mk = (id: string): Session => ({
        id, userId: "u_02", refreshTokenHash: `hash_${id}`,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        createdAt: new Date().toISOString(),
      });
      await store.createSession(mk("s_a"));
      await store.createSession(mk("s_b"));
      await store.revokeAllSessionsForUser("u_02");
      expect(await store.findSessionByTokenHash("hash_s_a")).toBeNull();
      expect(await store.findSessionByTokenHash("hash_s_b")).toBeNull();
    });

    it("filters events by zone and time range with pagination", async () => {
      const base = Date.parse("2026-01-01T00:00:00.000Z");
      const events = Array.from({ length: 10 }, (_, i) =>
        makeEvent(`ev_c_${i}`, i % 2 === 0 ? "z_lobby" : "z_cafeteria",
          new Date(base + i * 60_000).toISOString()),
      );
      await store.insertEvents(events);

      const lobby = await store.queryEvents({
        zoneId: "z_lobby",
        from: "2026-01-01T00:00:00.000Z",
        to: "2026-01-01T00:10:00.000Z",
        page: 1, pageSize: 3,
      });
      expect(lobby.total).toBe(5);
      expect(lobby.data).toHaveLength(3);
      expect(lobby.data.every((e) => e.zoneId === "z_lobby")).toBe(true);

      const windowed = await store.queryEvents({
        from: new Date(base + 2 * 60_000).toISOString(),
        to: new Date(base + 4 * 60_000).toISOString(),
        page: 1, pageSize: 100,
      });
      expect(windowed.total).toBe(3);
    });

    it("deletes events older than a cutoff", async () => {
      await store.insertEvents([
        makeEvent("ev_old", "z_lobby", "2020-01-01T00:00:00.000Z"),
      ]);
      const deleted = await store.deleteEventsBefore("2021-01-01T00:00:00.000Z");
      expect(deleted).toBeGreaterThanOrEqual(1);
      const after = await store.queryEvents({
        to: "2021-01-01T00:00:00.000Z", page: 1, pageSize: 10,
      });
      expect(after.total).toBe(0);
    });

    it("round-trips report lifecycle and CSV payloads", async () => {
      const report: Report = {
        id: "r_test1", name: "T", type: "occupancy-summary", status: "queued",
        createdBy: "u_01", createdAt: new Date().toISOString(),
        filters: { from: "2026-01-01", to: "2026-01-02" },
      };
      await store.createReport(report);
      await store.updateReport("r_test1", { status: "completed", summary: { a: 1 } });
      const got = await store.getReport("r_test1");
      expect(got?.status).toBe("completed");
      expect(got?.summary).toEqual({ a: 1 });

      await store.saveReportCsv("r_test1", "h1,h2\n1,2");
      expect(await store.getReportCsv("r_test1")).toBe("h1,h2\n1,2");
      await store.deleteReport("r_test1");
      expect(await store.getReport("r_test1")).toBeNull();
      expect(await store.getReportCsv("r_test1")).toBeNull();
    });

    it("persists system config changes", async () => {
      await store.setConfig({
        eventRetentionDays: 45, detectionSensitivity: 0.7, aiServiceEnabled: true,
      });
      expect((await store.getConfig()).eventRetentionDays).toBe(45);
    });

    it("appends audit entries, newest first", async () => {
      await store.appendAudit({
        id: "a_1", ts: "2026-01-01T00:00:00Z", actorId: "u_01", action: "x",
      });
      await store.appendAudit({
        id: "a_2", ts: "2026-01-02T00:00:00Z", actorId: "u_01", action: "y",
      });
      const list = await store.listAudit({ page: 1, pageSize: 10 });
      expect(list.data[0].id).toBe("a_2");
    });
  });
}

// ---- JsonFileStore (local mock mode) against a temp directory ----

let tmpDir: string;

runContractTests("JsonFileStore (mock mode)", async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wisense-store-"));
  const store = new JsonFileStore({ seedDir: SEED_DIR, dataDir: tmpDir });
  await store.init();
  return store;
});

describe("JsonFileStore persistence", () => {
  it("state written by one instance is visible to the next", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wisense-persist-"));
    const a = new JsonFileStore({ seedDir: SEED_DIR, dataDir: dir });
    await a.init();
    await a.createUser(makeUser("u_persist", "persist@wisense.local"));
    // Wait out the debounced write.
    await new Promise((r) => setTimeout(r, 900));

    const b = new JsonFileStore({ seedDir: SEED_DIR, dataDir: dir });
    await b.init();
    expect((await b.findUserByEmail("persist@wisense.local"))?.id).toBe("u_persist");
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

afterAll(() => {
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

// VPS/CI: enable once PrismaStore is implemented —
// if (process.env.DATA_MODE === "prisma") {
//   runContractTests("PrismaStore (postgres)", async () => { ... });
// }
