/**
 * Friday, Saturday and Sunday for the issue week `eventsThisWeek` selects.
 * Days before today are left out, so an ended day is never listed.
 */

import { eventsThisWeek, openingWeekendDates, weekendDatesInWindow } from './week-range.ts';

export interface WeekendDay<T extends { dates: readonly string[] }> {
  date: string;
  events: T[];
}

export interface WeekendIssue {
  week_start: string;
  week_end: string;
}

/**
 * Friday, Saturday and Sunday of the current issue, including days already past.
 * When the homepage issue is supplied, use the next Friday–Sunday that still
 * overlaps that issue, so a Tuesday festive publish shows Christmas weekend
 * rather than the Friday–Sunday that has already finished.
 */
export function weekendDates(today: string, issue?: WeekendIssue | null): string[] {
  if (issue?.week_start && issue.week_end) {
    const inIssue = weekendDatesInWindow(issue.week_start, issue.week_end);
    const upcoming = inIssue.filter((date) => date >= today);
    if (upcoming.length > 0) {
      const friday = upcoming.find((date) => {
        const [year, month, day] = date.split('-').map(Number);
        return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)).getUTCDay() === 5;
      });
      if (friday) return [friday, addDaysIso(friday, 1), addDaysIso(friday, 2)].filter((date) => date >= issue.week_start && date <= issue.week_end);
      return upcoming.slice(0, 3);
    }
  }
  const { start } = eventsThisWeek(today);
  return openingWeekendDates(start);
}

function addDaysIso(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Remaining Friday–Sunday dates, then the events that still fall on each one.
 * An event can sit under more than one day. Past dates are not grouped.
 */
export function groupWeekendEvents<T extends { dates: readonly string[] }>(
  today: string,
  events: readonly T[],
  issue?: WeekendIssue | null,
): WeekendDay<T>[] {
  return weekendDates(today, issue)
    .filter((date) => date >= today)
    .map((date) => ({
      date,
      events: events.filter((event) => event.dates.includes(date)),
    }));
}
