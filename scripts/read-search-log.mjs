#!/usr/bin/env node
/**
 * Read the first-party location search log.
 *
 *   node scripts/read-search-log.mjs
 *   node scripts/read-search-log.mjs --days 14
 *   node scripts/read-search-log.mjs --from 2026-11-22 --to 2026-12-05 --summary
 *
 * SEARCH_LOG_READ_TOKEN is required. LW_BASE_URL defaults to
 * https://littleweekender.co.uk. Neither value is printed.
 */

import { existsSync, readFileSync } from 'node:fs';

const DEFAULT_BASE = 'https://littleweekender.co.uk';
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`Usage: node scripts/read-search-log.mjs [--days 14] [--from YYYY-MM-DD --to YYYY-MM-DD] [--summary]

Reads SEARCH_LOG_READ_TOKEN from the environment (or a local .env file).
Reads LW_BASE_URL from the environment. The default is ${DEFAULT_BASE}.
Prints the JSON response. --summary adds top queries, zero-result queries, and hub counts.`);
  process.exit(0);
}

loadEnvFile();

const token = process.env.SEARCH_LOG_READ_TOKEN?.trim() ?? '';
if (!token) {
  console.error('SEARCH_LOG_READ_TOKEN is not set.');
  process.exit(1);
}

let args;
try {
  args = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Could not read those arguments.');
  process.exit(1);
}

const base = parseBase(process.env.LW_BASE_URL?.trim() || DEFAULT_BASE);
const url = new URL('/api/search-log', base);
url.searchParams.set('from', args.from);
url.searchParams.set('to', args.to);

const response = await fetch(url, {
  headers: {
    accept: 'application/json',
    authorization: `Bearer ${token}`,
  },
  redirect: 'manual',
});

if (response.status >= 300 && response.status < 400) {
  console.error(`Read failed (${response.status}). The base URL redirected. The token was not sent on.`);
  process.exit(1);
}

const text = await response.text();
if (!response.ok) {
  console.error(`Read failed (${response.status}).`);
  const snippet = text.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (snippet && !snippet.includes(token)) console.error(snippet);
  process.exit(1);
}

let payload;
try {
  payload = JSON.parse(text);
} catch {
  console.error('The search log did not return JSON.');
  process.exit(1);
}

console.log(JSON.stringify(payload, null, 2));
if (args.summary) {
  const events = Array.isArray(payload?.events) ? payload.events : [];
  printSummary(events);
}

function parseArgs(argv) {
  let from = '';
  let to = '';
  let days = '';
  let summary = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--summary') summary = true;
    else if (arg === '--from') from = argv[++i] ?? '';
    else if (arg === '--to') to = argv[++i] ?? '';
    else if (arg === '--days') days = argv[++i] ?? '';
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if ((from || to) && days) throw new Error('Use --from and --to, or --days, not both.');
  if (Boolean(from) !== Boolean(to)) throw new Error('Pass both --from and --to.');
  if (from || to) {
    if (!parseIsoDay(from) || !parseIsoDay(to)) throw new Error('Use YYYY-MM-DD for --from and --to.');
    if (from > to) throw new Error('--from is after --to.');
    return { from, to, summary };
  }
  const count = days === '' ? 14 : Number(days);
  if (!Number.isInteger(count) || count < 1 || count > 31) throw new Error('--days must be a whole number from 1 to 31.');
  const end = utcDay(new Date());
  return { from: addUtcDays(end, -(count - 1)), to: end, summary };
}

function parseBase(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('LW_BASE_URL is not a URL.');
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !local) throw new Error('LW_BASE_URL must use https.');
  if (url.username || url.password) throw new Error('LW_BASE_URL must not include a username or password.');
  return url;
}

function printSummary(events) {
  const queries = new Map();
  const zeros = new Map();
  const hubs = new Map();
  for (const event of events) {
    if (!event || typeof event !== 'object') continue;
    if (typeof event.matched_hub === 'string' && event.matched_hub) bump(hubs, event.matched_hub);
    if (event.event !== 'location_search' || typeof event.query !== 'string') continue;
    const query = event.query || '(empty)';
    bump(queries, query);
    if (event.zero_results === true) bump(zeros, query);
  }
  console.log('\nTop queries');
  printCounts(queries);
  console.log('\nZero-result queries');
  printCounts(zeros);
  console.log('\nHubs');
  printCounts(hubs);
}

function bump(map, key) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function printCounts(map) {
  const rows = [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en-GB')).slice(0, 20);
  if (rows.length === 0) {
    console.log('  (none)');
    return;
  }
  for (const [key, count] of rows) console.log(`  ${count}\t${key}`);
}

function utcDay(date) {
  return date.toISOString().slice(0, 10);
}

function parseIsoDay(value) {
  const match = DAY.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return value;
}

function addUtcDays(day, days) {
  const [year, month, date] = day.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

function loadEnvFile() {
  if (!existsSync('.env')) return;
  const text = readFileSync('.env', 'utf8');
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
