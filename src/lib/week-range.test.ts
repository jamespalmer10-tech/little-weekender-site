import assert from 'node:assert/strict';
import test from 'node:test';
import {
  eventsThisWeek,
  formatWeekRange,
  fridayThursdayContaining,
  isMondaySundayWeek,
  openingWeekendDates,
  placeEventDates,
  weekendDatesInWindow,
  selectCurrentWeek,
  selectHomepageWeek,
  type DatedWeek,
} from './week-range.ts';

function week(slug: string, start: string, end: string): DatedWeek {
  return { slug, meta: { week_start: start, week_end: end } };
}

const archived = [
  week('2026-11-23', '2026-11-23', '2026-11-29'),
  week('2026-11-30', '2026-11-30', '2026-12-06'),
];

const withFirstThursday = [
  ...archived,
  week('2026-12-11', '2026-12-11', '2026-12-17'),
];

test('Friday–Thursday labels put the weekday on each end', () => {
  assert.equal(formatWeekRange('2026-12-11', '2026-12-17'), 'Fri 11 – Thu 17 Dec');
  assert.equal(formatWeekRange('2026-11-27', '2026-12-03'), 'Fri 27 Nov – Thu 3 Dec');
  assert.equal(formatWeekRange('2026-12-25', '2027-01-07'), 'Fri 25 Dec 2026 – Thu 7 Jan 2027');
});

test('Monday–Sunday archives keep the long label', () => {
  assert.equal(isMondaySundayWeek('2026-11-30', '2026-12-06'), true);
  assert.equal(isMondaySundayWeek('2026-12-11', '2026-12-17'), false);
  assert.equal(formatWeekRange('2026-11-23', '2026-11-29'), '23–29 November 2026');
  assert.equal(formatWeekRange('2026-11-30', '2026-12-06'), '30 November – 6 December 2026');
  assert.equal(
    formatWeekRange('2026-12-28', '2027-01-03'),
    'Monday 28 December 2026 – Sunday 3 January 2027',
  );
});

test('an explicit label replaces the computed range', () => {
  assert.equal(formatWeekRange('2026-12-22', '2026-12-24', 'Festive issue'), 'Festive issue');
  assert.equal(formatWeekRange('2026-12-22', '2026-12-24'), 'Tue 22 – Thu 24 Dec');
});

test('the Friday–Thursday window contains Friday through the next Thursday', () => {
  assert.deepEqual(fridayThursdayContaining('2026-12-11'), { start: '2026-12-11', end: '2026-12-17' });
  assert.deepEqual(fridayThursdayContaining('2026-12-12'), { start: '2026-12-11', end: '2026-12-17' });
  assert.deepEqual(fridayThursdayContaining('2026-12-13'), { start: '2026-12-11', end: '2026-12-17' });
  assert.deepEqual(fridayThursdayContaining('2026-12-17'), { start: '2026-12-11', end: '2026-12-17' });
  assert.deepEqual(fridayThursdayContaining('2026-12-10'), { start: '2026-12-04', end: '2026-12-10' });
});

test('Thursday send day uses the upcoming Friday–Thursday issue', () => {
  assert.deepEqual(eventsThisWeek('2026-12-10'), { start: '2026-12-11', end: '2026-12-17' });
  assert.deepEqual(eventsThisWeek('2026-12-09'), { start: '2026-12-04', end: '2026-12-10' });
  assert.deepEqual(eventsThisWeek('2026-12-11'), { start: '2026-12-11', end: '2026-12-17' });
  assert.deepEqual(eventsThisWeek('2026-12-13'), { start: '2026-12-11', end: '2026-12-17' });
  assert.deepEqual(eventsThisWeek('2026-12-17'), { start: '2026-12-18', end: '2026-12-24' });
});

test('weekday-only spans stay off the All week block and the weekend leads a Friday issue', () => {
  const mondayToThursday = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];
  assert.deepEqual(placeEventDates(mondayToThursday), { kind: 'days', dates: ['2026-12-14'] });
  assert.deepEqual(placeEventDates(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']), {
    kind: 'all-week',
  });
  assert.deepEqual(placeEventDates(['2026-12-11', '2026-12-12']), { kind: 'days', dates: ['2026-12-11', '2026-12-12'] });
  assert.deepEqual(openingWeekendDates('2026-12-11'), ['2026-12-11', '2026-12-12', '2026-12-13']);
  assert.deepEqual(openingWeekendDates('2026-11-30'), []);
  assert.equal(openingWeekendDates('2026-12-11').includes('2026-12-14'), false);
  assert.deepEqual(weekendDatesInWindow('2026-12-23', '2027-01-07').slice(0, 3), [
    '2026-12-25',
    '2026-12-26',
    '2026-12-27',
  ]);
});

test('2026-12-11 is current across the gap after 2026-11-30, with no 2026-12-07 issue', () => {
  assert.equal(selectCurrentWeek(archived, '2026-12-02')?.slug, '2026-11-30');
  assert.equal(selectCurrentWeek(withFirstThursday, '2026-12-08')?.slug, '2026-12-11');
  assert.equal(selectCurrentWeek(withFirstThursday, '2026-12-10')?.slug, '2026-12-11');
  assert.equal(selectCurrentWeek(withFirstThursday, '2026-12-11')?.slug, '2026-12-11');
  assert.equal(selectCurrentWeek(withFirstThursday, '2026-12-17')?.slug, '2026-12-11');
  assert.equal(selectCurrentWeek(withFirstThursday, '2026-12-18')?.slug, '2026-12-11');

  const withLater = [...withFirstThursday, week('2026-12-18', '2026-12-18', '2026-12-24')];
  assert.equal(selectCurrentWeek(withLater, '2026-12-08')?.slug, '2026-12-11');
  assert.equal(selectCurrentWeek(withLater, '2026-12-12')?.slug, '2026-12-11');
  assert.equal(selectCurrentWeek(withLater, '2026-12-18')?.slug, '2026-12-18');
  assert.equal(selectCurrentWeek([], '2026-12-11'), null);
});

test('a Thursday build shows the published issue that starts tomorrow', () => {
  const published = [
    ...withFirstThursday,
    week('2026-12-18', '2026-12-18', '2026-12-22'),
  ];
  assert.equal(selectHomepageWeek(published, '2026-12-17')?.slug, '2026-12-18');
  assert.equal(selectHomepageWeek(published, '2026-12-18')?.slug, '2026-12-18');
  assert.equal(selectHomepageWeek(published, '2026-12-12')?.slug, '2026-12-11');
  assert.equal(selectHomepageWeek(published, '2026-12-10')?.slug, '2026-12-11');
  assert.equal(selectHomepageWeek(published, '2026-12-08')?.slug, '2026-12-11');
  assert.equal(selectHomepageWeek(published, '2026-12-23')?.slug, '2026-12-18');
  assert.equal(selectHomepageWeek([], '2026-12-17'), null);
  assert.equal(selectCurrentWeek(published, '2026-12-17')?.slug, '2026-12-11');
});

test('a Tuesday build shows a published issue that starts tomorrow', () => {
  const published = [
    ...withFirstThursday,
    week('2026-12-18', '2026-12-18', '2026-12-22'),
    week('2026-12-23', '2026-12-23', '2027-01-07'),
  ];
  assert.equal(selectHomepageWeek(published, '2026-12-21')?.slug, '2026-12-18');
  assert.equal(selectHomepageWeek(published, '2026-12-22')?.slug, '2026-12-23');
  assert.equal(selectHomepageWeek(published, '2026-12-23')?.slug, '2026-12-23');
  assert.equal(selectCurrentWeek(published, '2026-12-22')?.slug, '2026-12-18');
});
