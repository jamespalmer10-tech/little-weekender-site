/**
 * Friday, Saturday and Sunday for the issue week `eventsThisWeek` selects.
 * Days before today are left out, so an ended day is never listed.
 */

import { eventsThisWeek, openingWeekendDates } from './week-range.ts';

export interface WeekendDay<T extends { dates: readonly string[] }> {
  date: string;
  events: T[];
}

/** Friday, Saturday and Sunday of the current issue, including days already past. */
export function weekendDates(today: string): string[] {
  const { start } = eventsThisWeek(today);
  return openingWeekendDates(start);
}

/**
 * Remaining Friday–Sunday dates, then the events that still fall on each one.
 * An event can sit under more than one day. Past dates are not grouped.
 */
export function groupWeekendEvents<T extends { dates: readonly string[] }>(
  today: string,
  events: readonly T[],
): WeekendDay<T>[] {
  return weekendDates(today)
    .filter((date) => date >= today)
    .map((date) => ({
      date,
      events: events.filter((event) => event.dates.includes(date)),
    }));
}
