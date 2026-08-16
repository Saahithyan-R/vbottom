import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sanitizedAttendance from "@/test/fixtures/vtop-attendance.sanitized.json";
import { normalizeAttendanceResponse } from "@/lib/vtop/attendance/normalizer";
import { VtopIntegrationError, type SafeVtopAuthChallenge, type SafeVtopConnection } from "@/lib/vtop/types";
import { beginVtopChallengeWithDependencies, completeVtopChallengeWithDependencies, verifyVtopConnectionWithDependencies } from "../vtop-connection-service";

const connection: SafeVtopConnection = { connected: true, authorizedId: "25BCE1225", semesterId: "SANITIZED-SEMESTER-1", expiresAt: new Date("2099-08-15T12:00:00Z") };
const challenge: SafeVtopAuthChallenge = { challengeToken: "safe-token", captchaImage: "data:image/jpeg;base64,U0FGRQ==", expiresAt: new Date("2099-08-15T11:05:00Z") };
const attendance = normalizeAttendanceResponse(sanitizedAttendance);

describe("direct VTOP connection orchestration", () => {
  it("starts a CAPTCHA challenge without returning credentials", async () => {
    const password = "ephemeral-password";
    const result = await beginVtopChallengeWithDependencies("user-1", { username: "25BCE1225", password }, { begin: async () => challenge });
    expect(result).toEqual(challenge);
    expect(JSON.stringify(result)).not.toContain(password);
  });

  it("completes authentication then synchronizes attendance once", async () => {
    const calls: string[] = [];
    const result = await completeVtopChallengeWithDependencies("user-1", { challengeToken: "token", captchaAnswer: "ABC123" }, {
      complete: async userId => { calls.push(`complete:${userId}`); return connection; },
      syncAttendance: async userId => { calls.push(`attendance:${userId}`); return attendance; },
    });
    expect(calls).toEqual(["complete:user-1", "attendance:user-1"]);
    expect(result).toMatchObject({ connected: true, attendanceCourses: 1 });
  });

  it("keeps a successful connection when the initial attendance request fails", async () => {
    const result = await completeVtopChallengeWithDependencies("user-1", { challengeToken: "token", captchaAnswer: "ABC123" }, {
      complete: async () => connection,
      syncAttendance: async () => { throw new Error("sanitized failure"); },
    });
    expect(result).toMatchObject({ connected: true, attendanceSyncFailed: true });
  });

  it("does not request attendance when no current semester was observed", async () => {
    let attendanceCalled = false;
    const result = await completeVtopChallengeWithDependencies("user-1", { challengeToken: "token", captchaAnswer: "ABC123" }, {
      complete: async () => ({ ...connection, semesterId: undefined }),
      syncAttendance: async () => { attendanceCalled = true; return attendance; },
    });
    expect(attendanceCalled).toBe(false);
    expect(result.attendanceCourses).toBeUndefined();
  });

  it("verifies through one safe authenticated provider request", async () => {
    const users: string[] = [];
    const result = await verifyVtopConnectionWithDependencies("user-2", { verify: async userId => { users.push(userId); return { ...connection, authorizedId: "25BCE1226" }; } });
    expect(users).toEqual(["user-2"]);
    expect(result.authorizedId).toBe("25BCE1226");
  });

  it.each(["SESSION_EXPIRED", "UNAVAILABLE", "UNEXPECTED_RESPONSE"] as const)("surfaces %s from the authenticated verification request", async code => {
    await expect(verifyVtopConnectionWithDependencies("user-2", { verify: async () => { throw new VtopIntegrationError(code); } })).rejects.toMatchObject({ code });
  });
});

describe("client-output security", () => {
  it("keeps credentials, cookies, and CSRF out of client components", () => {
    const component = readFileSync(new URL("../../components/settings/vtop-integration-card.tsx", import.meta.url), "utf8");
    expect(component).not.toMatch(/JSESSIONID|cookiesession1|\bcsrf\b/i);
    expect(component).not.toMatch(/localStorage|sessionStorage/);
  });
});
