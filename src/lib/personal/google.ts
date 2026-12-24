/** Google Calendário as the panel shows it (2026-12-24). Client-safe. */
export type GoogleCalendarView = { id: string; label: string; primary: boolean };
export type GoogleEventView = {
  id: string;
  calendarId: string;
  title: string;
  day: string;
  start: string | null;
  end: string | null;
  repeats: boolean;
};
export type CalendarAnswer = {
  connected: boolean;
  calendars: GoogleCalendarView[];
  events: GoogleEventView[];
};
