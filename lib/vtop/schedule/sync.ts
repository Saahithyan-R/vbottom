import { VtopIntegrationError, type VtopSessionData } from "../types";
import { normalizeScheduleResponse } from "./normalizer";
import type { NormalizedSchedulePayload, ScheduleProviderClient, ScheduleProviderOptions, ScheduleRepository } from "./types";

export async function syncScheduleWithDependencies(
  userId: string,
  dependencies: {
    loadSession(userId: string): Promise<VtopSessionData | null>;
    client: ScheduleProviderClient;
    repository: ScheduleRepository;
  },
  options?: ScheduleProviderOptions,
): Promise<NormalizedSchedulePayload> {
  const session = await dependencies.loadSession(userId);
  if (!session) throw new VtopIntegrationError("CONNECTION_REQUIRED");
  if (session.expiresAt <= new Date()) throw new VtopIntegrationError("SESSION_EXPIRED");
  const raw = await dependencies.client.getSchedule(session, options);
  const normalized = normalizeScheduleResponse(raw, options?.semesterId ?? session.semesterId);
  await dependencies.repository.save(userId, normalized);
  return normalized;
}
