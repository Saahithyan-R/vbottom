import { VtopIntegrationError, type VtopSessionData } from "../types";
import { normalizeGradesResponse } from "./normalizer";
import type { GradesProviderClient, GradesProviderOptions, GradesRepository, NormalizedGradesPayload } from "./types";

export async function syncGradesWithDependencies(
  userId: string,
  dependencies: {
    loadSession(userId: string): Promise<VtopSessionData | null>;
    client: GradesProviderClient;
    repository: GradesRepository;
  },
  options?: GradesProviderOptions,
): Promise<NormalizedGradesPayload> {
  const session = await dependencies.loadSession(userId);
  if (!session) throw new VtopIntegrationError("CONNECTION_REQUIRED");
  if (session.expiresAt <= new Date()) throw new VtopIntegrationError("SESSION_EXPIRED");
  const raw = await dependencies.client.getGrades(session, options);
  const normalized = normalizeGradesResponse(raw);
  await dependencies.repository.save(userId, normalized);
  return normalized;
}
