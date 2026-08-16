import type { VtopSessionData } from "../types";

export interface ScheduleProviderOptions {
  semesterId?: string;
}

export interface NormalizedScheduleEntry {
  providerId?: string;
  identityKey: string;
  courseExternalId?: string;
  courseCode: string;
  courseTitle: string;
  date: string;
  startsAt: Date;
  endsAt: Date;
  slot?: string;
  venue?: string;
  faculty?: string;
  courseType?: string;
}

export interface NormalizedSchedulePayload {
  semesterId: string;
  semesterName: string;
  entries: NormalizedScheduleEntry[];
}

export interface ScheduleProviderClient {
  getSchedule(session: VtopSessionData, options?: ScheduleProviderOptions): Promise<unknown>;
}

export interface ScheduleRepository {
  save(userId: string, schedule: NormalizedSchedulePayload): Promise<void>;
}
