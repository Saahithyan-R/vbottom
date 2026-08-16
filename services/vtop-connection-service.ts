import "server-only";
import type { NormalizedAttendancePayload } from "@/lib/vtop/attendance/types";
import {
  beginVtopConnectionForUser,
  completeVtopConnectionForUser,
  verifyVtopSessionForUser,
} from "@/lib/vtop/service";
import type { SafeVtopAuthChallenge, SafeVtopConnection } from "@/lib/vtop/types";
import { VtopIntegrationError } from "@/lib/vtop/types";
import { syncAttendance } from "@/services/attendance-service";

interface DirectConnectionDependencies {
  begin(userId: string, username: string, password: string): Promise<SafeVtopAuthChallenge>;
  complete(userId: string, challengeToken: string, captchaAnswer: string): Promise<SafeVtopConnection>;
  verify(userId: string): Promise<SafeVtopConnection>;
  syncAttendance(userId: string): Promise<NormalizedAttendancePayload>;
}

export interface SafeVtopVerification extends SafeVtopConnection {
  verifiedAt: Date;
  attendanceCourses?: number;
  attendanceSyncFailed?: boolean;
}

export type VtopConnectionVerification =
  | ({ status: "CONNECTED" } & SafeVtopVerification)
  | { status: "SESSION_EXPIRED" | "DISCONNECTED" | "VTOP_UNAVAILABLE" | "INVALID_RESPONSE" };

const productionDependencies: DirectConnectionDependencies = {
  begin: beginVtopConnectionForUser,
  complete: completeVtopConnectionForUser,
  verify: verifyVtopSessionForUser,
  syncAttendance,
};

export function beginVtopChallengeWithDependencies(
  userId: string,
  credentials: { username: string; password: string },
  dependencies: Pick<DirectConnectionDependencies, "begin">,
) {
  return dependencies.begin(userId, credentials.username, credentials.password);
}

export function beginVtopChallenge(userId: string, username: string, password: string) {
  return beginVtopChallengeWithDependencies(userId, { username, password }, productionDependencies);
}

export async function completeVtopChallengeWithDependencies(
  userId: string,
  input: { challengeToken: string; captchaAnswer: string },
  dependencies: Pick<DirectConnectionDependencies, "complete" | "syncAttendance">,
): Promise<SafeVtopVerification> {
  const connection = await dependencies.complete(userId, input.challengeToken, input.captchaAnswer);
  let attendanceCourses: number | undefined;
  let attendanceSyncFailed: boolean | undefined;
  if (connection.semesterId) {
    try {
      const attendance = await dependencies.syncAttendance(userId);
      attendanceCourses = attendance.courses.length;
    } catch {
      attendanceSyncFailed = true;
    }
  }
  return { ...connection, attendanceCourses, attendanceSyncFailed, verifiedAt: new Date() };
}

export function completeVtopChallenge(userId: string, challengeToken: string, captchaAnswer: string) {
  return completeVtopChallengeWithDependencies(userId, { challengeToken, captchaAnswer }, productionDependencies);
}

export async function verifyVtopConnectionWithDependencies(
  userId: string,
  dependencies: Pick<DirectConnectionDependencies, "verify">,
): Promise<SafeVtopVerification> {
  const connection = await dependencies.verify(userId);
  return { ...connection, verifiedAt: new Date() };
}

export async function verifyVtopConnection(userId: string): Promise<VtopConnectionVerification> {
  try {
    const result = await verifyVtopConnectionWithDependencies(userId, productionDependencies);
    return { status: "CONNECTED", ...result };
  } catch (error) {
    if (!(error instanceof VtopIntegrationError)) throw error;
    if (error.code === "SESSION_EXPIRED" || error.code === "INVALID_SESSION") return { status: "SESSION_EXPIRED" };
    if (error.code === "CONNECTION_REQUIRED") return { status: "DISCONNECTED" };
    if (error.code === "UNAVAILABLE" || error.code === "NETWORK_FAILURE" || error.code === "TIMEOUT") return { status: "VTOP_UNAVAILABLE" };
    return { status: "INVALID_RESPONSE" };
  }
}
