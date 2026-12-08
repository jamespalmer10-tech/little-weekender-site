import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatWeekRange,
  fridayThursdayContaining,
  isMondaySundayWeek,
  selectCurrentWeek,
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
