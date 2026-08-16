import "server-only";
import type { AttendanceProviderClient } from "../../attendance/types";
import type { AcademicEventsProviderClient, FoundationProviderOptions, StaffProviderClient } from "../../foundation/types";
import type { GradesProviderClient, GradesProviderOptions } from "../../grades/types";
import type { ScheduleProviderClient, ScheduleProviderOptions } from "../../schedule/types";
import type { VtopSessionData } from "../../types";
import { VtopIntegrationError } from "../../types";
import { fetchDirectAttendance } from "./attendance";
import { DirectVtopAuthClient } from "./auth";
import { fetchDirectAcademicEvents } from "./foundation";
import { fetchDirectGrades } from "./grades";
import { fetchDirectStaff } from "./staff";
import { fetchDirectSchedule } from "./schedule";

export class DirectVtopProvider extends DirectVtopAuthClient implements AttendanceProviderClient, ScheduleProviderClient, GradesProviderClient, AcademicEventsProviderClient, StaffProviderClient {
  constructor(private readonly providerOptions: { baseUrl?: string; fetch?: typeof fetch } = {}) {
    super(providerOptions);
  }

  getAttendance(session: VtopSessionData) {
    return fetchDirectAttendance(session, this.providerOptions);
  }

  getSchedule(session: VtopSessionData, options?: ScheduleProviderOptions) {
    return fetchDirectSchedule(session, options?.semesterId, this.providerOptions);
  }

  getGrades(session: VtopSessionData, options?: GradesProviderOptions) {
    return fetchDirectGrades(session, options?.semesterId, this.providerOptions);
  }

  getCalendarEvents(session: VtopSessionData, options?: FoundationProviderOptions) {
    return fetchDirectAcademicEvents(session, options?.semesterId, this.providerOptions);
  }

  getStaff(session: VtopSessionData, options?: FoundationProviderOptions) {
    return fetchDirectStaff(session, options?.semesterId, this.providerOptions);
  }
}

export function createVtopProvider() {
  if ((process.env.VTOP_PROVIDER?.trim() || "direct") !== "direct") throw new VtopIntegrationError("NOT_CONFIGURED");
  return new DirectVtopProvider();
}
