import { addDays, clockRange, type NewsletterEvent } from './weeks';

function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function stamp(date = new Date()): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function localStamp(isoDate: string, time: string | null): string {
  const day = isoDate.replace(/-/g, '');
  if (!time) return day;
  return `${day}T${time.replace(':', '')}00`;
}

/** One calendar file per event, with a block for each upcoming date. */
export function buildIcs(event: NewsletterEvent): string {
  const when = clockRange(`${event.when_label}\n${event.times}`);
  const description = [event.blurb, event.times, event.price, event.caveat, event.url].filter(Boolean).join('\n');
  const dates = event.dates.length > 0 ? event.dates : [];
  const blocks = dates.map((date) => {
    const start = localStamp(date, when.start);
    const lines = [
      'BEGIN:VEVENT',
      `UID:${event.id}-${date}@littleweekender.co.uk`,
      `DTSTAMP:${stamp()}`,
      when.start ? `DTSTART;TZID=Europe/London:${start}` : `DTSTART;VALUE=DATE:${start}`,
    ];
    if (when.start && when.end) {
      lines.push(`DTEND;TZID=Europe/London:${localStamp(date, when.end)}`);
    } else if (!when.start) {
      lines.push(`DTEND;VALUE=DATE:${localStamp(addDays(date, 1), null)}`);
    }
    lines.push(
      `SUMMARY:${escapeText(event.name)}`,
      `LOCATION:${escapeText(event.place || event.area)}`,
      `DESCRIPTION:${escapeText(description)}`,
    );
    if (event.url) lines.push(`URL:${event.url}`);
    lines.push('END:VEVENT');
    return lines.join('\r\n');
  });

  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Little Weekender//EN', 'CALSCALE:GREGORIAN', ...blocks, 'END:VCALENDAR', ''].join(
    '\r\n',
  );
}
