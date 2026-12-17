import assert from 'node:assert/strict';
import test from 'node:test';
import { featuredFirst } from './listing-order.ts';

interface Row {
  id: string;
  featured?: boolean;
  dates: string[];
}

function byListing(a: Row, b: Row): number {
  return featuredFirst(a, b) || (a.dates[0] ?? '').localeCompare(b.dates[0] ?? '') || a.id.localeCompare(b.id);
}

test('a featured event leads even when a later day is its only date', () => {
  const rows: Row[] = [
    { id: 'friday', dates: ['2026-12-18'] },
    { id: 'saturday', dates: ['2026-12-19'] },
    { id: 'carols', featured: true, dates: ['2026-12-20'] },
  ];
  assert.deepEqual([...rows].sort(byListing).map((row) => row.id), ['carols', 'friday', 'saturday']);
});

test('events without featured stay in date order', () => {
  const rows: Row[] = [
    { id: 'sunday', featured: false, dates: ['2026-12-20'] },
    { id: 'friday', dates: ['2026-12-18'] },
    { id: 'saturday', dates: ['2026-12-19'] },
  ];
  assert.deepEqual([...rows].sort(byListing).map((row) => row.id), ['friday', 'saturday', 'sunday']);
});
