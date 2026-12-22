/**
 * Issue windows. New issues run Friday to Thursday and are keyed by the Friday.
 * Saved Monday–Sunday issues keep the long date label they already use.
 */

export interface DatedWeek {
  slug: string;
  meta: { week_start: string; week_end: string };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function utcDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
}

export function addDays(iso: string, days: number): string {
  const date = utcDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 0 Sunday … 5 Friday … 6 Saturday, from the ISO date itself. */
export function weekdayIndex(iso: string): number {
  return utcDate(iso).getUTCDay();
}

/** Monday through the Sunday six days later. Older archived issues use this. */
export function isMondaySundayWeek(start: string, end: string): boolean {
  return ISO_DATE.test(start) && ISO_DATE.test(end) && weekdayIndex(start) === 1 && addDays(start, 6) === end;
}

/**
 * Friday–Thursday window that contains `iso`.
 * Friday is day 0, so Saturday and Sunday stay at the front of the week.
 */
export function fridayThursdayContaining(iso: string): { start: string; end: string } {
  const sinceFriday = (weekdayIndex(iso) + 2) % 7;
  const start = addDays(iso, -sinceFriday);
  return { start, end: addDays(start, 6) };
}

/**
 * "This week" on /events. Thursday is the send day, so the filter covers the
 * Friday–Thursday issue that starts the next morning. Every other day uses
 * the Friday–Thursday week that contains today.
 */
export function eventsThisWeek(today: string): { start: string; end: string } {
  if (weekdayIndex(today) === 4) return fridayThursdayContaining(addDays(today, 1));
  return fridayThursdayContaining(today);
}

/** Friday, Saturday and Sunday of a Friday-start issue. Empty for any other start day. */
export function openingWeekendDates(weekStart: string): string[] {
  if (!ISO_DATE.test(weekStart) || weekdayIndex(weekStart) !== 5) return [];
  return [weekStart, addDays(weekStart, 1), addDays(weekStart, 2)];
}

/**
 * Friday–Sunday dates that fall inside an issue window.
 * A Wednesday-start festive issue still has its first Friday inside the window.
 */
export function weekendDatesInWindow(weekStart: string, weekEnd: string): string[] {
  if (!ISO_DATE.test(weekStart) || !ISO_DATE.test(weekEnd) || weekEnd < weekStart) return [];
  const dates: string[] = [];
  let cursor = weekStart;
  let guard = 0;
  while (cursor <= weekEnd && guard < 400) {
    const day = weekdayIndex(cursor);
    if (day === 5 || day === 6 || day === 0) dates.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return dates;
}

function isWeekendDate(iso: string): boolean {
  const day = weekdayIndex(iso);
  return day === 5 || day === 6 || day === 0;
}

/**
 * Where an event sits on an issue page.
 * A span of four or more days that includes Friday, Saturday or Sunday is
 * "all week". A span of only Monday–Thursday is listed once, on its first day,
 * so it cannot sit above the weekend. Shorter runs stay on each of their days.
 */
export function placeEventDates(dates: string[]): { kind: 'all-week' } | { kind: 'days'; dates: string[] } {
  const sorted = [...dates].filter((date) => ISO_DATE.test(date)).sort();
  if (sorted.length === 0 || (sorted.length >= 4 && sorted.some(isWeekendDate))) return { kind: 'all-week' };
  if (sorted.length >= 4) return { kind: 'days', dates: [sorted[0] ?? ''] };
  return { kind: 'days', dates: sorted };
}

function longDay(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(utcDate(iso));
}

function formatLegacyWeekRange(start: string, end: string): string {
  const [startYear, startMonth, startDay] = start.split('-').map(Number);
  const [endYear, endMonth, endDay] = end.split('-').map(Number);
  const startDate = utcDate(start);
  const endDate = utcDate(end);
  const month = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
  const sameMonth = startYear === endYear && startMonth === endMonth;

  if (sameMonth) {
    return `${startDay}–${endDay} ${month.format(endDate)} ${endYear}`;
  }
  if (startYear === endYear) {
    return `${startDay} ${month.format(startDate)} – ${endDay} ${month.format(endDate)} ${endYear}`;
  }
  return `${longDay(start)} ${startYear} – ${longDay(end)} ${endYear}`;
}

function formatCompactWeekRange(start: string, end: string): string {
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' });
  const month = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
  const startDate = utcDate(start);
  const endDate = utcDate(end);
  const startWeekday = weekday.format(startDate);
  const endWeekday = weekday.format(endDate);
  const startMonth = month.format(startDate);
  const endMonth = month.format(endDate);
  const startDay = Number(start.slice(8, 10));
  const endDay = Number(end.slice(8, 10));
  const startYear = start.slice(0, 4);
  const endYear = end.slice(0, 4);

  if (startYear === endYear && startMonth === endMonth) {
    return `${startWeekday} ${startDay} – ${endWeekday} ${endDay} ${endMonth}`;
  }
  if (startYear === endYear) {
    return `${startWeekday} ${startDay} ${startMonth} – ${endWeekday} ${endDay} ${endMonth}`;
  }
  return `${startWeekday} ${startDay} ${startMonth} ${startYear} – ${endWeekday} ${endDay} ${endMonth} ${endYear}`;
}

/**
 * Visible issue range. An explicit label wins. Monday–Sunday archives keep
 * the long form. Everything else, including Friday–Thursday, uses
 * "Fri 11 – Thu 17 Dec".
 */
export function formatWeekRange(start: string, end: string, label = ''): string {
  const custom = label.trim();
  if (custom) return custom;
  if (isMondaySundayWeek(start, end)) return formatLegacyWeekRange(start, end);
  return formatCompactWeekRange(start, end);
}

/**
 * Issue to show for `today` (YYYY-MM-DD, Europe/London).
 * The window that contains today wins. A gap before the next issue, such as
 * the days after 2026-11-30 and before 2026-12-11, shows that next issue.
 * If every issue is already over, the latest one stays up.
 */
export function selectCurrentWeek<T extends DatedWeek>(weeks: T[], today: string): T | null {
  if (weeks.length === 0) return null;
  const ordered = [...weeks].sort(
    (a, b) => a.meta.week_start.localeCompare(b.meta.week_start) || a.slug.localeCompare(b.slug),
  );
  const containing = ordered.find((week) => week.meta.week_start <= today && today <= week.meta.week_end);
  if (containing) return containing;
  const upcoming = ordered.find((week) => week.meta.week_start > today);
  if (upcoming) return upcoming;
  return ordered[ordered.length - 1] ?? null;
}

/**
 * Homepage issue at build time (Europe/London).
 * A published file whose start is today or tomorrow is shown straight away,
 * including a Thursday build for the issue that starts on Friday.
 * If the newest file is further off than that, the usual rule applies:
 * the window that contains today, the next issue in a gap, or the latest file.
 */
export function selectHomepageWeek<T extends DatedWeek>(weeks: T[], today: string): T | null {
  if (!ISO_DATE.test(today)) return selectCurrentWeek(weeks, today);
  const tomorrow = addDays(today, 1);
  const ordered = [...weeks].sort(
    (a, b) => a.meta.week_start.localeCompare(b.meta.week_start) || a.slug.localeCompare(b.slug),
  );
  const newest = [...ordered].reverse().find((week) => week.meta.week_start <= tomorrow);
  if (newest && (newest.meta.week_start > today || today <= newest.meta.week_end)) return newest;
  return selectCurrentWeek(weeks, today);
}
