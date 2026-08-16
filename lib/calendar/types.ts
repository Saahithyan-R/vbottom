import type { CalendarItemSource, CalendarItemType } from "@/services/calendar-service";

export interface CalendarDisplayItem {
  id: string;
  entityId: string;
  source: CalendarItemSource;
  type: CalendarItemType;
  title: string;
  description?: string;
  startsAt: string;
  endsAt?: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  displayDate: string;
  displayTime: string;
  allDay: boolean;
  courseId?: string;
  courseCode?: string;
  location?: string;
  status?: string;
  category?: string;
  priority?: number;
  readOnly: boolean;
}

export interface CalendarCourseOption { id: string; code: string; name: string }
