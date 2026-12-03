#!/usr/bin/env node
/**
 * Assign REFERRAL_CODE and REFERRAL_COUNT=0 to Brevo contacts that lack them.
 * Keep the alphabet in step with src/lib/referral.ts.
 *
 *   BREVO_API_KEY=... node scripts/backfill-referral-codes.mjs --dry-run
 *   BREVO_API_KEY=... node scripts/backfill-referral-codes.mjs
 */

import { existsSync, readFileSync } from 'node:fs';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{7,8}$/;
const API = 'https://api.brevo.com/v3';
const dryRun = process.argv.includes('--dry-run');

if (process.argv.includes('--help')) {
  console.log(`Usage: node scripts/backfill-referral-codes.mjs [--dry-run]

Reads BREVO_API_KEY from the environment, or from a .env file in the current directory.
Assigns a referral code and a zero count to every Brevo contact that does not already have them.
--dry-run prints the totals and does not update anyone.`);
  process.exit(0);
}

loadEnvFile();

const apiKey = process.env.BREVO_API_KEY?.trim() ?? '';
if (!apiKey) {
  console.error('BREVO_API_KEY is not set.');
  process.exit(1);
}

const contacts = await listContacts();
const used = new Set();
for (const contact of contacts) {
  const code = normalise(attr(contact, 'REFERRAL_CODE'));
  if (code) used.add(code);
}

let assignCode = 0;
let setCount = 0;
let unchanged = 0;
let updated = 0;

for (const contact of contacts) {
  const email = typeof contact.email === 'string' ? contact.email.trim() : '';
  if (!email) continue;
  const attributes = {};
  const existing = normalise(attr(contact, 'REFERRAL_CODE'));
  if (!existing) {
    attributes.REFERRAL_CODE = freshCode(used);
    assignCode += 1;
  }
  if (missingCount(attr(contact, 'REFERRAL_COUNT'))) {
    attributes.REFERRAL_COUNT = 0;
    setCount += 1;
  }
  if (!Object.keys(attributes).length) {
    unchanged += 1;
    continue;
  }
  if (!dryRun) {
    await updateContact(email, attributes);
    updated += 1;
    if (updated % 25 === 0) console.log(`Updated ${updated} contacts…`);
    await sleep(120);
  }
}

console.log(dryRun ? 'Dry run. No contacts were updated.' : `Updated ${updated} contacts.`);
console.log(`Scanned ${contacts.length}.`);
console.log(`${dryRun ? 'Would assign' : 'Assigned'} a referral code on ${assignCode}.`);
console.log(`${dryRun ? 'Would set' : 'Set'} REFERRAL_COUNT to 0 on ${setCount}.`);
console.log(`Already complete: ${unchanged}.`);

function freshCode(codes) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    let code = '';
    for (const byte of bytes) code += ALPHABET[byte & 31];
    if (!codes.has(code)) {
      codes.add(code);
      return code;
    }
  }
  throw new Error('Could not allocate a unique referral code.');
}

function normalise(value) {
  const code = String(value ?? '').trim().toUpperCase();
  return CODE_RE.test(code) ? code : '';
}

function missingCount(value) {
  return value == null || (typeof value === 'string' && value.trim() === '');
}

function attr(contact, key) {
  const attributes = contact.attributes ?? {};
  if (Object.prototype.hasOwnProperty.call(attributes, key)) return attributes[key];
  const found = Object.keys(attributes).find((name) => name.toLowerCase() === key.toLowerCase());
  return found ? attributes[found] : undefined;
}

async function listContacts() {
  const all = [];
  let offset = 0;
  const limit = 50;
  for (;;) {
    const data = await request(`/contacts?limit=${limit}&offset=${offset}&sort=asc`);
    const page = Array.isArray(data.contacts) ? data.contacts : [];
    all.push(...page);
    offset += page.length;
    if (page.length < limit) break;
    if (typeof data.count === 'number' && offset >= data.count) break;
  }
  return all;
}

async function updateContact(email, attributes) {
  await request(`/contacts/${encodeURIComponent(email)}`, {
    method: 'PUT',
    body: JSON.stringify({ attributes }),
  });
}

async function request(path, init = {}, attempt = 0) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
      ...(init.headers ?? {}),
    },
  });
  if (res.status === 429 && attempt < 4) {
    const retryAfter = Number(res.headers.get('retry-after'));
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * (attempt + 1));
    return request(path, init, attempt + 1);
  }
  if (res.status === 204) return {};
  const text = await res.text();
  if (!res.ok) {
    if (res.status === 400 && /attribute/i.test(text)) {
      console.error('Brevo rejected an attribute. Create REFERRAL_CODE (text) and REFERRAL_COUNT (number), then run this again.');
    } else {
      console.error(`Brevo request failed (${res.status}).`);
    }
    process.exit(1);
  }
  if (!text) return {};
  return JSON.parse(text);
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
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
