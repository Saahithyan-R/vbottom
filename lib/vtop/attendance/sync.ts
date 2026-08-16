import { normalizeAttendanceResponse } from "./normalizer";
import type { AttendanceProviderClient, AttendanceRepository, NormalizedAttendancePayload } from "./types";
import type { VtopSessionData } from "../types";
import { VtopIntegrationError } from "../types";

export async function syncAttendanceWithDependencies(
  userId: string,
  dependencies: {
    loadSession(userId: string): Promise<VtopSessionData | null>;
    client: AttendanceProviderClient;
    repository: AttendanceRepository;
  },
): Promise<NormalizedAttendancePayload> {
  const session = await dependencies.loadSession(userId);
  if (!session) throw new VtopIntegrationError("CONNECTION_REQUIRED");
  if (session.expiresAt <= new Date()) throw new VtopIntegrationError("SESSION_EXPIRED");
  const raw = await dependencies.client.getAttendance(session);
  const normalized = normalizeAttendanceResponse(raw, session.semesterId);
  await dependencies.repository.save(userId, normalized);
  return normalized;
}
