import { describe, expect, it } from "vitest";
import { VtopIntegrationError, type VtopSessionData } from "../../types";
import { syncScheduleWithDependencies } from "../sync";
import type { NormalizedSchedulePayload, ScheduleProviderClient, ScheduleRepository } from "../types";

const activeSession: VtopSessionData = {
  authorizedId: "22BCE0001",
  cookies: "mock-cookie-never-returned",
  csrf: "mock-csrf-never-returned",
  semesterId: "SM-1",
  createdAt: new Date("2026-08-15T10:00:00Z"),
  expiresAt: new Date("2099-08-15T11:00:00Z"),
};

const rawSchedule = {
  scheduleRes: {
    semester: "Fall 2026-27",
    schedule: [
      { classId: "CLASS-1", courseCode: "CSE2001", courseTitle: "Database Systems", date: "2026-08-18", startTime: "10:00", endTime: "11:00" },
      { classId: "CLASS-2", courseCode: "MAT2001", courseTitle: "Probability", date: "2026-08-19", startTime: "11:00", endTime: "12:00" },
    ],
  },
};

class MemoryScheduleRepository implements ScheduleRepository {
  private records = new Map<string, Map<string, NormalizedSchedulePayload["entries"][number]>>();
  async save(userId: string, schedule: NormalizedSchedulePayload) {
    this.records.set(userId, new Map(schedule.entries.map(entry => [entry.identityKey, structuredClone(entry)])));
  }
  entriesFor(userId: string) { return [...(this.records.get(userId)?.values() ?? [])]; }
}

const client: ScheduleProviderClient = { getSchedule: async () => rawSchedule };

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ name: "VtopIntegrationError", code });
}

describe("syncScheduleWithDependencies", () => {
  it("loads only the requested user's session and returns safe normalized data", async () => {
    const repository = new MemoryScheduleRepository();
    const loadedFor: string[] = [];
    const result = await syncScheduleWithDependencies("user-1", {
      loadSession: async userId => { loadedFor.push(userId); return activeSession; },
      client,
      repository,
    });
    expect(loadedFor).toEqual(["user-1"]);
    expect(result.entries).toHaveLength(2);
    expect(result).not.toHaveProperty("cookies");
    expect(result).not.toHaveProperty("csrf");
    expect(repository.entriesFor("user-1")).toHaveLength(2);
  });

  it("rejects a missing session before calling the provider", async () => {
    let providerCalled = false;
    await expectCode(syncScheduleWithDependencies("user-1", {
      loadSession: async () => null,
      client: { getSchedule: async () => { providerCalled = true; return rawSchedule; } },
      repository: new MemoryScheduleRepository(),
    }), "CONNECTION_REQUIRED");
    expect(providerCalled).toBe(false);
  });

  it("rejects an expired session before calling the provider", async () => {
    let providerCalled = false;
    await expectCode(syncScheduleWithDependencies("user-1", {
      loadSession: async () => ({ ...activeSession, expiresAt: new Date("2000-01-01T00:00:00Z") }),
      client: { getSchedule: async () => { providerCalled = true; return rawSchedule; } },
      repository: new MemoryScheduleRepository(),
    }), "SESSION_EXPIRED");
    expect(providerCalled).toBe(false);
  });

  it("surfaces a provider network failure without persistence", async () => {
    const repository = new MemoryScheduleRepository();
    await expectCode(syncScheduleWithDependencies("user-1", {
      loadSession: async () => activeSession,
      client: { getSchedule: async () => { throw new VtopIntegrationError("NETWORK_FAILURE"); } },
      repository,
    }), "NETWORK_FAILURE");
    expect(repository.entriesFor("user-1")).toEqual([]);
  });

  it("is idempotent across duplicate synchronization", async () => {
    const repository = new MemoryScheduleRepository();
    const dependencies = { loadSession: async () => activeSession, client, repository };
    await syncScheduleWithDependencies("user-1", dependencies);
    await syncScheduleWithDependencies("user-1", dependencies);
    await syncScheduleWithDependencies("user-1", dependencies);
    expect(repository.entriesFor("user-1")).toHaveLength(2);
  });

  it("keeps synchronized schedules isolated by user", async () => {
    const repository = new MemoryScheduleRepository();
    await syncScheduleWithDependencies("user-1", { loadSession: async userId => userId === "user-1" ? activeSession : null, client, repository });
    await syncScheduleWithDependencies("user-2", {
      loadSession: async userId => userId === "user-2" ? { ...activeSession, authorizedId: "22BCE0002" } : null,
      client: { getSchedule: async () => ({ scheduleRes: { semester: "Fall 2026-27", schedule: [{ classId: "CLASS-3", courseCode: "ENG1001", courseTitle: "English", date: "2026-08-20", startTime: "09:00", endTime: "10:00" }] } }) },
      repository,
    });
    expect(repository.entriesFor("user-1").map(entry => entry.courseCode)).toEqual(["CSE2001", "MAT2001"]);
    expect(repository.entriesFor("user-2").map(entry => entry.courseCode)).toEqual(["ENG1001"]);
  });
});
