import assert from 'node:assert/strict';
import test from 'node:test';
import { groupWeekendEvents, weekendDates } from './this-weekend.ts';

test('the current issue’s Friday to Sunday is the weekend, and past days drop off', () => {
  assert.deepEqual(weekendDates('2026-12-11'), ['2026-12-11', '2026-12-12', '2026-12-13']);
  assert.deepEqual(weekendDates('2026-12-15'), ['2026-12-11', '2026-12-12', '2026-12-13']);
  assert.deepEqual(
    groupWeekendEvents('2026-12-15', [{ id: 'past', dates: ['2026-12-12', '2026-12-13'] }]),
    [],
  );
  assert.deepEqual(
    groupWeekendEvents('2026-12-13', [
      { id: 'both', dates: ['2026-12-12', '2026-12-13'] },
      { id: 'friday', dates: ['2026-12-11'] },
    ]).map((day) => ({ date: day.date, ids: day.events.map((event) => event.id) })),
    [{ date: '2026-12-13', ids: ['both'] }],
  );
});

test('Thursday uses the next issue’s Friday to Sunday', () => {
  assert.deepEqual(weekendDates('2026-12-17'), ['2026-12-18', '2026-12-19', '2026-12-20']);
  const grouped = groupWeekendEvents('2026-12-17', [
    { id: 'sat', dates: ['2026-12-19'] },
    { id: 'weekday', dates: ['2026-12-21'] },
  ]);
  assert.deepEqual(
    grouped.map((day) => day.events.map((event) => event.id)),
    [[], ['sat'], []],
  );
});

test('a Friday still lists every remaining weekend day an event runs', () => {
  const grouped = groupWeekendEvents('2026-12-11', [{ id: 'span', dates: ['2026-12-11', '2026-12-12'] }]);
  assert.deepEqual(
    grouped.map((day) => [day.date, day.events.length]),
    [
      ['2026-12-11', 1],
      ['2026-12-12', 1],
      ['2026-12-13', 0],
    ],
  );
});

test('a Tuesday festive publish lists the issue’s coming Friday to Sunday', () => {
  const festive = { week_start: '2026-12-23', week_end: '2027-01-07' };
  assert.deepEqual(weekendDates('2026-12-22', festive), ['2026-12-25', '2026-12-26', '2026-12-27']);
  assert.deepEqual(weekendDates('2026-12-23', festive), ['2026-12-25', '2026-12-26', '2026-12-27']);
  const grouped = groupWeekendEvents(
    '2026-12-22',
    [
      { id: 'christmas-eve', dates: ['2026-12-24'] },
      { id: 'boxing-day', dates: ['2026-12-26'] },
    ],
    festive,
  );
  assert.deepEqual(
    grouped.map((day) => ({ date: day.date, ids: day.events.map((event) => event.id) })),
    [
      { date: '2026-12-25', ids: [] },
      { date: '2026-12-26', ids: ['boxing-day'] },
      { date: '2026-12-27', ids: [] },
    ],
  );
});

test('on New Year’s Day the festive weekend is Friday to Sunday 1–3 Jan', () => {
  const festive = { week_start: '2026-12-23', week_end: '2027-01-07' };
  assert.deepEqual(weekendDates('2027-01-01', festive), ['2027-01-01', '2027-01-02', '2027-01-03']);
  const grouped = groupWeekendEvents(
    '2027-01-01',
    [
      { id: 'cromer-new-years-day-fireworks', dates: ['2027-01-01'] },
      { id: 'winter-wonderland-norwich', dates: ['2027-01-01', '2027-01-02', '2027-01-03'] },
      { id: 'hickling-wildlife-watch-raptor-roost', dates: ['2027-01-09'] },
      { id: 'norwich-puppet-theatre-hansel-and-gretel', dates: ['2026-12-31'] },
    ],
    festive,
  );
  assert.deepEqual(
    grouped.map((day) => ({ date: day.date, ids: day.events.map((event) => event.id) })),
    [
      { date: '2027-01-01', ids: ['cromer-new-years-day-fireworks', 'winter-wonderland-norwich'] },
      { date: '2027-01-02', ids: ['winter-wonderland-norwich'] },
      { date: '2027-01-03', ids: ['winter-wonderland-norwich'] },
    ],
  );
});

test('on Saturday 2 Jan the remaining weekend lists Saturday sessions and drops Friday-only events', () => {
  const festive = { week_start: '2026-12-23', week_end: '2027-01-07' };
  assert.deepEqual(weekendDates('2027-01-02', festive), ['2027-01-02', '2027-01-03']);
  const grouped = groupWeekendEvents(
    '2027-01-02',
    [
      { id: 'cromer-new-years-day-fireworks', dates: ['2027-01-01'] },
      { id: 'garage-my-first-panto', dates: ['2027-01-01'] },
      { id: 'hunstanton-library-storytime-colouring', dates: ['2027-01-02', '2027-01-09'] },
      { id: 'earlham-library-art-and-games', dates: ['2027-01-02', '2027-01-09'] },
      { id: 'winter-wonderland-norwich', dates: ['2027-01-01', '2027-01-02', '2027-01-03'] },
      { id: 'museum-of-norwich-make-room-for-christmas', dates: ['2027-01-02'] },
    ],
    festive,
  );
  assert.deepEqual(
    grouped.map((day) => ({ date: day.date, ids: day.events.map((event) => event.id) })),
    [
      {
        date: '2027-01-02',
        ids: [
          'hunstanton-library-storytime-colouring',
          'earlham-library-art-and-games',
          'winter-wonderland-norwich',
          'museum-of-norwich-make-room-for-christmas',
        ],
      },
      { date: '2027-01-03', ids: ['winter-wonderland-norwich'] },
    ],
  );
});
