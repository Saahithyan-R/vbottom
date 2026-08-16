import { describe, expect, it } from "vitest";
import { VtopIntegrationError, type VtopSessionData } from "../../types";
import { syncGradesWithDependencies } from "../sync";
import type { GradesProviderClient, GradesRepository, NormalizedGradesPayload } from "../types";

const activeSession: VtopSessionData = {
  authorizedId: "22BCE0001",
  cookies: "mock-cookie-never-returned",
  csrf: "mock-csrf-never-returned",
  semesterId: "SM-1",
  createdAt: new Date("2026-08-15T10:00:00Z"),
  expiresAt: new Date("2099-08-15T11:00:00Z"),
};

const rawGrades = {
  marksRes: {
    cgpa: { creditsRequired: "160", creditsEarned: "45", cgpa: "8.82" },
    courses: [],
    semesters: [{ semesterId: "SM-1", semesterName: "Fall 2026-27", sgpa: "8.75", courses: [
      { externalId: "GRADE-1", courseCode: "CSE2001", courseTitle: "Database Systems", credits: "4", grade: "A" },
      { externalId: "GRADE-2", courseCode: "MAT2001", courseTitle: "Probability", credits: "4", grade: "S" },
    ] }],
  },
};

class MemoryGradesRepository implements GradesRepository {
  private records = new Map<string, NormalizedGradesPayload>();
  async save(userId: string, grades: NormalizedGradesPayload) { this.records.set(userId, structuredClone(grades)); }
  forUser(userId: string) { return this.records.get(userId); }
  countFor(userId: string) { return this.records.get(userId)?.semesters.reduce((total, semester) => total + semester.grades.length, 0) ?? 0; }
}

const client: GradesProviderClient = { getGrades: async () => rawGrades };

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ name: "VtopIntegrationError", code });
}

describe("syncGradesWithDependencies", () => {
  it("loads only the requested user's session and returns no session secrets", async () => {
    const repository = new MemoryGradesRepository();
    const loadedFor: string[] = [];
    const result = await syncGradesWithDependencies("user-1", {
      loadSession: async userId => { loadedFor.push(userId); return activeSession; },
      client,
      repository,
    });
    expect(loadedFor).toEqual(["user-1"]);
    expect(result.summary.cgpa).toBe(8.82);
    expect(repository.countFor("user-1")).toBe(2);
    expect(result).not.toHaveProperty("cookies");
    expect(result).not.toHaveProperty("csrf");
  });

  it("rejects a missing session before calling the provider", async () => {
    let providerCalled = false;
    await expectCode(syncGradesWithDependencies("user-1", {
      loadSession: async () => null,
      client: { getGrades: async () => { providerCalled = true; return rawGrades; } },
      repository: new MemoryGradesRepository(),
    }), "CONNECTION_REQUIRED");
    expect(providerCalled).toBe(false);
  });

  it("rejects an expired session before calling the provider", async () => {
    let providerCalled = false;
    await expectCode(syncGradesWithDependencies("user-1", {
      loadSession: async () => ({ ...activeSession, expiresAt: new Date("2000-01-01T00:00:00Z") }),
      client: { getGrades: async () => { providerCalled = true; return rawGrades; } },
      repository: new MemoryGradesRepository(),
    }), "SESSION_EXPIRED");
    expect(providerCalled).toBe(false);
  });

  it("surfaces provider network failure without persistence", async () => {
    const repository = new MemoryGradesRepository();
    await expectCode(syncGradesWithDependencies("user-1", {
      loadSession: async () => activeSession,
      client: { getGrades: async () => { throw new VtopIntegrationError("NETWORK_FAILURE"); } },
      repository,
    }), "NETWORK_FAILURE");
    expect(repository.countFor("user-1")).toBe(0);
  });

  it("is idempotent across repeated synchronization", async () => {
    const repository = new MemoryGradesRepository();
    const dependencies = { loadSession: async () => activeSession, client, repository };
    await syncGradesWithDependencies("user-1", dependencies);
    await syncGradesWithDependencies("user-1", dependencies);
    await syncGradesWithDependencies("user-1", dependencies);
    expect(repository.countFor("user-1")).toBe(2);
  });

  it("keeps academic results isolated by authenticated user", async () => {
    const repository = new MemoryGradesRepository();
    await syncGradesWithDependencies("user-1", { loadSession: async userId => userId === "user-1" ? activeSession : null, client, repository });
    await syncGradesWithDependencies("user-2", {
      loadSession: async userId => userId === "user-2" ? { ...activeSession, authorizedId: "22BCE0002" } : null,
      client: { getGrades: async () => ({ marksRes: { courses: [], cgpa: { cgpa: "9.50" } } }) },
      repository,
    });
    expect(repository.forUser("user-1")?.summary.cgpa).toBe(8.82);
    expect(repository.forUser("user-2")?.summary.cgpa).toBe(9.5);
    expect(repository.countFor("user-2")).toBe(0);
  });
});
