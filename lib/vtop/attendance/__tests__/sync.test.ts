import { describe, expect, it } from "vitest";
import { syncAttendanceWithDependencies } from "../sync";
import type { AttendanceProviderClient, AttendanceRepository, NormalizedAttendancePayload } from "../types";
import type { VtopSessionData } from "../../types";
import { VtopIntegrationError } from "../../types";

const activeSession: VtopSessionData = {
  authorizedId: "22BCE0001",
  cookies: "mock-cookie-never-returned",
  csrf: "mock-csrf-never-returned",
  semesterId: "SM-1",
  createdAt: new Date("2026-08-15T10:00:00Z"),
  expiresAt: new Date("2099-08-15T11:00:00Z"),
};

const rawAttendance = {
  attRes: {
    semester: "Fall 2026-27",
    attendance: [
      { classId: "CLS-1", courseCode: "CSE1001", courseTitle: "Programming", attendedClasses: "9", totalClasses: "10", viewLink: [] },
      { classId: "CLS-2", courseCode: "MAT1001", courseTitle: "Calculus", attendedClasses: "7", totalClasses: "10", viewLink: [] },
    ],
  },
};

class MemoryAttendanceRepository implements AttendanceRepository {
  private records = new Map<string, NormalizedAttendancePayload>();

  async save(userId: string, attendance: NormalizedAttendancePayload) {
    this.records.set(userId, structuredClone(attendance));
  }

  forUser(userId: string) {
    return this.records.get(userId);
  }

  countForUser(userId: string) {
    return this.records.get(userId)?.courses.length ?? 0;
  }
}

const client: AttendanceProviderClient = { getAttendance: async () => rawAttendance };

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ name: "VtopIntegrationError", code });
}

describe("syncAttendanceWithDependencies", () => {
  it("loads the current user's session, saves normalized data, and returns no session secrets", async () => {
    const repository = new MemoryAttendanceRepository();
    const loadedFor: string[] = [];
    const result = await syncAttendanceWithDependencies("user-1", {
      loadSession: async (userId) => { loadedFor.push(userId); return activeSession; },
      client,
      repository,
    });

    expect(loadedFor).toEqual(["user-1"]);
    expect(repository.countForUser("user-1")).toBe(2);
    expect(result.courses[0].attendancePercentage).toBe(90);
    expect(result).not.toHaveProperty("cookies");
    expect(result).not.toHaveProperty("csrf");
  });

  it("rejects a missing VTOP session before calling the provider", async () => {
    let providerCalled = false;
    await expectCode(syncAttendanceWithDependencies("user-1", {
      loadSession: async () => null,
      client: { getAttendance: async () => { providerCalled = true; return rawAttendance; } },
      repository: new MemoryAttendanceRepository(),
    }), "CONNECTION_REQUIRED");
    expect(providerCalled).toBe(false);
  });

  it("rejects an expired session before calling the provider", async () => {
    let providerCalled = false;
    await expectCode(syncAttendanceWithDependencies("user-1", {
      loadSession: async () => ({ ...activeSession, expiresAt: new Date("2000-01-01T00:00:00Z") }),
      client: { getAttendance: async () => { providerCalled = true; return rawAttendance; } },
      repository: new MemoryAttendanceRepository(),
    }), "SESSION_EXPIRED");
    expect(providerCalled).toBe(false);
  });

  it("is idempotent when the same attendance is synchronized repeatedly", async () => {
    const repository = new MemoryAttendanceRepository();
    const dependencies = { loadSession: async () => activeSession, client, repository };

    await syncAttendanceWithDependencies("user-1", dependencies);
    await syncAttendanceWithDependencies("user-1", dependencies);
    await syncAttendanceWithDependencies("user-1", dependencies);

    expect(repository.countForUser("user-1")).toBe(2);
  });

  it("keeps synchronized data isolated by authenticated user", async () => {
    const repository = new MemoryAttendanceRepository();
    await syncAttendanceWithDependencies("user-1", { loadSession: async (userId) => userId === "user-1" ? activeSession : null, client, repository });
    await syncAttendanceWithDependencies("user-2", {
      loadSession: async (userId) => userId === "user-2" ? { ...activeSession, authorizedId: "22BCE0002" } : null,
      client: { getAttendance: async () => ({ attRes: { semester: "Fall 2026-27", attendance: [{ classId: "CLS-3", courseCode: "ENG1001", courseTitle: "English", attendedClasses: 5, totalClasses: 5 }] } }) },
      repository,
    });

    expect(repository.forUser("user-1")?.courses.map(({ courseCode }) => courseCode)).toEqual(["CSE1001", "MAT1001"]);
    expect(repository.forUser("user-2")?.courses.map(({ courseCode }) => courseCode)).toEqual(["ENG1001"]);
  });

  it("surfaces provider network failure without attempting persistence", async () => {
    const repository = new MemoryAttendanceRepository();
    await expectCode(syncAttendanceWithDependencies("user-1", {
      loadSession: async () => activeSession,
      client: { getAttendance: async () => { throw new VtopIntegrationError("NETWORK_FAILURE"); } },
      repository,
    }), "NETWORK_FAILURE");
    expect(repository.countForUser("user-1")).toBe(0);
  });
});
