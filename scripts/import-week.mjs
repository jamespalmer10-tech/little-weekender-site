#!/usr/bin/env node
/**
 * Import Newsletter Bot's events.json, or a file that is already in the
 * site's week shape, into src/data/weeks/<week_start>.json.
 *
 * The written file is the schema src/lib/weeks.ts already reads. No edit
 * to that loader is required for a normal week.
 *
 *   node scripts/import-week.mjs <events.json> [--out file] [--dry-run] [--allow-name] [--allow-missing-images]
 *
 * Every event needs an image. image_url is downloaded, converted to WebP,
 * and saved under public/event-images/. The week file stores that local
 * path, never the remote URL. image_alt and image_credit are read too.
 * An existing image or img object (url, alt, author, licence) still works.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveEventCoords } from '../src/lib/coords.ts';
import { mainPriceAmount, readOptionalEventFields, schemaAvailability } from '../src/lib/event-jsonld.ts';
import { featuredFirst } from '../src/lib/listing-order.ts';
import { formatWeekRange, fridayThursdayContaining } from '../src/lib/week-range.ts';

const PALETTE = [
  { colour: '#FFE7A3', accent: '#E2557A' },
  { colour: '#FFE0E6', accent: '#E2557A' },
  { colour: '#D9F2E6', accent: '#1F6B52' },
  { colour: '#E6E0FF', accent: '#3B2A4A' },
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const WINDOW = /^(\d{4}-\d{2}-\d{2})\s*\.\.\s*(\d{4}-\d{2}-\d{2})$/;
const FOUNDER_NAME = /\bjames(?:\s+palmer)?\b/i;
const INTERNAL_CAVEAT = /\b(not used in copy|not checkable|could not be checked|captcha|third-party|security check)\b/i;

const MONTHS = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const WEEKDAYS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const MONTH_PATTERN = Object.keys(MONTHS).join('|');
const WEEKDAY_PATTERN = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun';

const META_KEYS = [
  'newsletter',
  'site',
  'week_start',
  'week_end',
  'label',
  'timezone',
  'verified_on',
  'subject',
  'preheader',
  'intro',
  'preview',
];

const EVENT_KEYS = [
  'id',
  'pick',
  'featured',
  'area',
  'emoji',
  'colour',
  'accent',
  'name',
  'when_label',
  'dates',
  'times',
  'place',
  'lat',
  'lng',
  'price',
  'price_band',
  'price_tier',
  'price_from',
  'on_sale_date',
  'publish_date',
  'validFrom',
  'performer',
  'organiser',
  'ages',
  'age_min',
  'age_max',
  'booking',
  'availability',
  'availability_status',
  'blurb',
  'caveat',
  'url',
  'tags',
  'indoor',
  'image',
  'verified_on',
];

const IMAGE_KEYS = ['src', 'width', 'height', 'alt', 'credit', 'author', 'licence', 'licence_url', 'source_page'];
const TARGET_WIDTH = 800;
const WEBP_QUALITY = 75;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const IMAGE_USER_AGENT = 'LittleWeekender/1.0 (https://littleweekender.co.uk; event image import)';
const LOCAL_IMAGE = /^\/event-images\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;

const USAGE = `Usage: npm run import-week -- <events.json> [--out file] [--dry-run] [--allow-name] [--allow-missing-images]

Write src/data/weeks/<week_start>.json from Newsletter Bot's events.json.
Each event image is saved as WebP under public/event-images/.
--dry-run validates and prints a summary without writing.
--allow-name permits the founder name james / james palmer in the output.
--allow-missing-images keeps going when an event has no image_url, and prints a loud warning.`;

export class ImportWeekError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ImportWeekError';
  }
}

function asString(value) {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function asRecord(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  return {};
}

function hasOwn(record, key) {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function firstString(...values) {
  for (const value of values) {
    const text = asString(value);
    if (text) return text;
  }
  return '';
}

function asNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function unique(values) {
  const out = [];
  for (const value of values) {
    if (!out.includes(value)) out.push(value);
  }
  return out;
}

function isIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function asIsoDate(value) {
  const text = asString(value);
  if (isIsoDate(text)) return text;
  const match = text.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (match && isIsoDate(match[1])) return match[1];
  return '';
}

function addDays(iso, days) {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function eachDay(start, end) {
  if (!start || !end || start > end) return [];
  const out = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 400) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return out;
}

function weekdayOf(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function isWeekend(iso) {
  const day = weekdayOf(iso);
  return day === 0 || day === 6;
}

function isoFromParts(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isIsoDate(iso) ? iso : '';
}

function dateFromParts(day, month, yearText, weekStart, weekEnd) {
  const explicitYear = yearText ? Number(yearText) : 0;
  const year = explicitYear || Number(weekStart.slice(0, 4));
  let iso = isoFromParts(year, month, day);
  if (!iso || explicitYear) return iso;
  const weekMonth = Number(weekStart.slice(5, 7));
  if (iso < addDays(weekStart, -14) && weekMonth >= 11 && month <= 2) {
    return isoFromParts(year + 1, month, day) || iso;
  }
  if (weekEnd && iso > addDays(weekEnd, 14) && weekMonth <= 2 && month >= 11) {
    return isoFromParts(year - 1, month, day) || iso;
  }
  return iso;
}

function resolveBareDay(dayNum, weekday, weekStart, weekEnd) {
  const hits = [];
  for (const iso of eachDay(addDays(weekStart, -10), addDays(weekEnd, 10))) {
    if (Number(iso.slice(8, 10)) !== dayNum) continue;
    if (weekday != null && weekdayOf(iso) !== weekday) continue;
    hits.push(iso);
  }
  if (hits.length === 0) return '';
  return hits.find((iso) => iso >= weekStart && iso <= weekEnd) || hits[0];
}

function safeHex(value) {
  const raw = asString(value);
  return HEX.test(raw) ? raw : '';
}

function publishableUrl(value) {
  const raw = asString(value);
  if (!raw) return '';
  let url;
  try {
    url = new URL(raw);
  } catch {
    return '';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
  if (!url.searchParams.has('utm_content')) return raw;
  url.searchParams.delete('utm_content');
  return url.href;
}

function slugify(value) {
  const slug = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'event';
}

function inferAge(ages) {
  const text = ages.trim();
  if (!text) return { age_min: null, age_max: null };
  if (/all ages/i.test(text)) return { age_min: 0, age_max: null };
  const range = text.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (range) return { age_min: Number(range[1]), age_max: Number(range[2]) };
  const plus = text.match(/(\d+)\s*\+/);
  if (plus) return { age_min: Number(plus[1]), age_max: null };
  if (/\bbab(?:y|ies)\b/i.test(text)) return { age_min: 0, age_max: 1 };
  if (/\btoddlers?\b/i.test(text)) return { age_min: 1, age_max: 3 };
  if (/pre-?school/i.test(text)) return { age_min: 3, age_max: 5 };
  return { age_min: null, age_max: null };
}

function inferPriceTier(price, priceBand) {
  const band = priceBand.toLowerCase();
  if (band === 'free' || /^free\b/i.test(price.trim())) return 'free';
  const amount = mainPriceAmount(price);
  if (amount != null && amount < 5) return 'under5';
  return 'paid';
}

function defaultPriceBand(price, tier) {
  if (tier === 'free') return 'Free';
  const amount = mainPriceAmount(price);
  if (amount != null && amount >= 10) return '££';
  return '£';
}

const CHECK_MONTH =
  'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec';

const INTERNAL_SENTENCE = new RegExp(
  [
    '\\b(?:re-?checked|re-?confirmed|re-?confirms)\\b',
    '\\bpage unchanged\\b',
    '\\b(?:low|high)price\\b',
    '\\bsales status\\b',
    '\\b(?:on_sale|instock|outofstock|soldout|preorder)\\b',
    '\\bverified\\b',
    '\\bnot used in copy\\b',
    '\\bnot checkable\\b',
    '\\bcould not be checked\\b',
    '\\bcaptcha\\b',
    '\\bthird-party\\b',
    '\\bsecurity check\\b',
    'https?:\\/\\/',
    '\\bwww\\.',
    '\\bofficial (?:page|site)\\b',
    "\\b(?:organiser|organizer)(?:'s|’s)? (?:page|homepage|site)\\b",
    '\\bhomepage\\b',
    '\\bbooking page\\b',
    '\\bticketsolve\\b',
    '\\blisted in\\b',
    '\\bdiffers between listings\\b',
    "(?:isn't|is not|not) published\\b",
    '\\bprice line is ambiguous\\b',
    '\\bnot quoted\\b',
    '\\bticket calendar\\b',
    '\\blive slot availability\\b',
    '\\bthe card says\\b',
    '\\bcard says\\b',
    '\\bpage (?:said|says|notes|noted|showed|shows|lists|listed|confirms|confirmed)\\b',
    `\\b(?:checked|updated|update)\\s+\\d{1,2}\\s+(?:${CHECK_MONTH})\\b`,
    `\\(\\s*\\d{1,2}\\s+(?:${CHECK_MONTH})(?:\\s+\\d{4})?\\s*\\)`,
    `\\bpage\\b[^.]{0,40}\\b\\d{1,2}\\s+(?:${CHECK_MONTH})\\b`,
    `\\b\\d{1,2}\\s+(?:${CHECK_MONTH})\\b[^.]{0,24}\\bpage\\b`,
    '\\bnot stated\\b',
    '\\bcould not be fetched\\b',
    '\\bthe link is\\b',
    '\\bofficial events listing\\b',
    '\\breturns 403\\b',
    '\\bto the box\\b',
    '\\bchild suitability\\b',
    '\\bnot described as\\b',
    '\\boffertor(?:y|ies)\\b',
    '\\bmentioned on any\\b',
    '\\bno booking or charge mentioned\\b',
    "\\borganiser(?:'s|’s)? reply\\b",
    '\\bstatus\\s+[\'"“”‘’](?:available|on_sale|sold ?out|instock)',
    '\\bfacebook\\b',
    '\\bevidence\\b',
    '\\bsource page\\b',
    '\\bvenue page\\b',
    '\\bvisit page\\b',
    '\\bevent page\\b',
    '\\bprogramme timetable\\b',
    '\\bprices unchanged\\b',
    '\\bunchanged\\b',
    '\\bheader\\b',
    '\\bin-window\\b',
    '\\bticket system\\b',
    '\\bticket types not shown\\b',
    '\\blists ticket prices\\b',
    '\\bdigi ?tickets\\b',
    '\\b\\d+\\s+left\\b',
    '\\b(?:showed|shown as)\\b',
  ].join('|'),
  'i',
);

const INVENTORY_SOLD_OUT = /\bSOLD OUT\b/;

const LEAD_PATTERNS = [
  new RegExp(`^(?:update\\s+)?(?:re-?checked\\s+)?\\d{1,2}\\s+(?:${CHECK_MONTH})\\w*(?:\\s+\\d{4})?\\s*[:,]\\s*`, 'i'),
  new RegExp(
    `^(?:on\\s+)?\\d{1,2}\\s+(?:${CHECK_MONTH})\\w*(?:\\s+\\d{4})?\\s+(?:the\\s+)?(?:[\\w'’.-]+\\s+){0,8}page\\s+(?:said|says|notes|noted|showed|shows|lists|listed|confirms|confirmed)\\s+(?:that\\s+)?`,
    'i',
  ),
  /^(?:the\s+)?(?:official|booking|organiser(?:'s|’s)?|organizer(?:'s|’s)?|venue|zoo)\s+page\s+(?:said|says|notes|noted|showed|shows|lists|listed|confirms|confirmed)\s+(?:that\s+)?/i,
  /^(?:(?!homepage\b|page\b|site\b|feed\b)[\w'’.-]+\s+){0,8}(?:homepage|page|site|feed)\b\s*(?:,?\s*\d{1,2}\s+[A-Za-z]+)?\s*:\s*/i,
];

function isInternalSentence(text) {
  return INTERNAL_SENTENCE.test(text) || INVENTORY_SOLD_OUT.test(text);
}

const CHECK_PAREN =
  /\b(?:digi ?tickets|official|page|calendar|feed|ticketsolve|re-?checked)\b/i;
const BARE_CHECK_DATE = new RegExp(
  `^\\s*(?:on\\s+)?\\d{1,2}\\s+(?:${CHECK_MONTH})\\w*(?:\\s+\\d{4})?\\s*$`,
  'i',
);

/** Drop check-date asides and evidence emails before judging a sentence. */
function prepareSentence(sentence) {
  return sentence
    .replace(/\(([^()]*)\)/g, (match, inner) => (CHECK_PAREN.test(inner) || BARE_CHECK_DATE.test(inner) ? '' : match))
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, '')
    .replace(/\(\s*\)/g, '')
    .replace(/;\s*,/g, ';')
    .replace(/,\s*,/g, ',')
    .replace(/;\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();
}

function stripDepthZeroLead(text) {
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ':' && depth === 0) {
      const lead = text.slice(0, index);
      if (/\b(?:re-?checked|update)\b/i.test(lead)) return '';
      if (/\b(?:homepage|page|site|feed)\b/i.test(lead)) return text.slice(index + 1).trim();
      return text;
    }
  }
  return text;
}

function stripResearchLead(text) {
  const value = text.trim();
  for (const pattern of LEAD_PATTERNS) {
    const next = value.replace(pattern, '').trim();
    if (next && next !== value) return next;
  }
  return value;
}

function tidyClause(text) {
  let value = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[,;:\-–—]+/, '')
    .replace(/[;,]+(?=\s*[.;]|$)/g, '')
    .trim();
  if (!value) return '';
  value = value.charAt(0).toUpperCase() + value.slice(1);
  if (!/[.!?]$/.test(value)) value += '.';
  return value;
}

function splitSentences(text) {
  const out = [];
  for (const line of text.split(/\n+/)) {
    for (const part of line.trim().split(/(?<=[.!?])\s+(?=[A-Z0-9“"'])/)) {
      const sentence = part.trim();
      if (sentence) out.push(sentence);
    }
  }
  return out;
}

function visitorNote(text) {
  const note = text.trim();
  const lists = note.split(';').length - 1;
  if (!note || note.length > 240 || lists > 1) return '';
  if (isInternalSentence(note)) return '';
  return tidyClause(note);
}

function cleanSentence(sentence) {
  if (/isn'?t published\b/i.test(sentence) && /\bcheck on the day\b/i.test(sentence)) return sentence;
  const prepared = prepareSentence(sentence);
  if (!prepared) return '';
  if (prepared.length > 320) return '';
  if (!isInternalSentence(prepared)) return prepared === sentence ? sentence : tidyClause(prepared);
  const peeled = stripResearchLead(stripDepthZeroLead(prepared));
  const peeledNote = visitorNote(peeled);
  if (peeledNote && peeled !== prepared) return peeledNote;
  const parts = prepared.split(/\s*(?:\s[–—]\s|,\s+so\s+)\s*/);
  if (parts.length < 2) return '';
  const kept = [];
  for (const part of parts) {
    const note = visitorNote(stripResearchLead(part.trim()));
    if (note) kept.push(note);
  }
  return kept.join(' ');
}

const PHONE_NUMBER = /\b(?:\+44\s?|0)\d(?:[\d\s()-]{8,14})\d\b/g;
const POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/;

/** Long quotations are source extracts. An apostrophe inside a word, as in Children's, is not a quote mark. */
function stripSourceQuotes(text) {
  const marks = "'‘’\"“”";
  let out = '';
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (!marks.includes(ch)) {
      out += ch;
      continue;
    }
    const prev = text[index - 1] || '';
    const next = text[index + 1] || '';
    if (/[A-Za-z]/.test(prev) && /[A-Za-z]/.test(next)) {
      out += ch;
      continue;
    }
    let cursor = index + 1;
    let content = '';
    while (cursor < text.length) {
      const current = text[cursor];
      if (marks.includes(current)) {
        const before = text[cursor - 1] || '';
        const after = text[cursor + 1] || '';
        if (/[A-Za-z]/.test(before) && /[A-Za-z]/.test(after)) {
          content += current;
          cursor += 1;
          continue;
        }
        break;
      }
      content += current;
      cursor += 1;
    }
    if (cursor < text.length && marks.includes(text[cursor]) && content.trim().length >= 24) {
      out += ' ';
      index = cursor;
      continue;
    }
    out += ch;
  }
  return out.replace(/['‘’"“”]Book now['‘’"“”]/gi, ' ');
}

function stripPhoneNumbers(text) {
  return text.replace(PHONE_NUMBER, ' ').replace(/\s+([,.;:])/g, '$1').replace(/;\s*(?=[.]|$)/g, '').replace(/\s{2,}/g, ' ');
}

/** A street address with a postcode, for the place line. */
export function extractPostalAddress(text) {
  const source = asString(text);
  const match = source.match(POSTCODE);
  if (!match || match.index == null) return '';
  const before = source.slice(Math.max(0, match.index - 90), match.index);
  const tail = (before.split(/['‘’"“”:(;.]/).pop() || '').replace(/^[\s,.-]+/, '').trim();
  const line = `${tail} ${match[0]}`.replace(/\s+/g, ' ').trim();
  if (!/,/.test(line) || line.length > 90 || line.length < 8 || !/^[A-Z0-9]/.test(line)) return '';
  return line;
}

function dropPlaceLine(text, address) {
  if (!text || !address) return text;
  const key = address.toLowerCase().replace(/[^a-z0-9]/g, '');
  const kept = splitSentences(text).filter((sentence) => {
    const bare = sentence.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!bare) return false;
    if (bare === key) return false;
    if (key.length > 12 && bare.includes(key) && bare.length < key.length + 12) return false;
    return true;
  });
  if (kept.length === splitSentences(text).length) return text;
  return finishPublicText(kept.join(' '));
}

function rewriteCaveatNotes(text) {
  return stripPhoneNumbers(stripSourceQuotes(text))
    .replace(/\bAdded\s+\d{1,2}\s+\w+\s+at\s+James(?:\s+Palmer)?['’]s request[^.]*\.\s*/gi, '')
    .replace(
      /start time differs between listings \(([^)]+)\)(?:,\s*so\s+([^.?!]+))?\.?/gi,
      (_, times, so) =>
        `Listings give different start times (${times.replace(/\s+vs\.?\s+/gi, ' or ')}), so ${so ? so.trim() : 'aim for the afternoon'}.`,
    )
    .replace(/\bno tickets, booking or charge mentioned\b[^;]*;\s*/gi, '')
    .replace(/\bthe leaflet says\s+/gi, '')
    .replace(/\s*\(\s*\d+\s+of\s+\d+\s*\)/g, '')
    .replace(/\bno booking or charge mentioned\.?/gi, '');
}

function bracketsBalanced(text) {
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

function finishPublicText(text) {
  let value = text
    .replace(/\s+/g, ' ')
    .replace(/^[,;:\s]+/, '')
    .replace(/,\s*\./g, '.')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!value) return '';
  if (!bracketsBalanced(value)) value = value.replace(/[()]/g, '').replace(/\s+/g, ' ').trim();
  if (!value) return '';
  value = value.replace(/^general admission offer\s+/i, '');
  value = value.replace(/^slot availability not shown on (?:the )?organiser(?:['’]s)? page\s*/i, '');
  if (/^weekdays\b/i.test(value)) value = `Runs ${value.charAt(0).toLowerCase()}${value.slice(1)}`;
  if (/^[a-z]/.test(value)) value = value.charAt(0).toUpperCase() + value.slice(1);
  if (!/[.!?]['’"”]?$/.test(value)) value += '.';
  value = value.replace(/([.?!]\s+)([a-z])/g, (_, gap, letter) => gap + letter.toUpperCase());
  return value.replace(/\s+/g, ' ').trim();
}

/**
 * Visitor-facing caveat. Drops research and verification lines
 * (sales status, schema availability, price checks, re-checks, evidence URLs).
 * A sentence that is already public is left unchanged.
 */
export function cleanPublicCaveat(value) {
  const text = asString(value);
  if (!text) return '';
  const rewritten = rewriteCaveatNotes(text);
  const originalSentences = splitSentences(rewritten);
  const sentences = originalSentences.map((sentence) => stripAttributionLead(sentence));
  const cleaned = sentences.map(cleanSentence).filter(Boolean);
  const untouched =
    rewritten === text &&
    sentences.every((sentence, index) => sentence === originalSentences[index]) &&
    cleaned.length === sentences.length &&
    cleaned.every((sentence, index) => sentence === sentences[index]);
  if (untouched) return text;
  return finishPublicText(cleaned.join(' '));
}

const CHECK_BIT =
  /^(?:['"]?book now['"]?|page live|instock|on_sale|soldout)$/i;
const CHECK_BIT_PHRASE =
  /\b(?:could not|not checked|not shown|not visible|not checkable|re-?checked|javascript|ticket calendar|official page|events listing|organiser(?:['’]s)? (?:page|site)|eventbrite availability|page live|live availability|live slot)\b/i;

function parenHasCheck(inner) {
  return (
    CHECK_BIT_PHRASE.test(inner) ||
    /\b(?:instock|on_sale|soldout)\b/i.test(inner) ||
    /^\s*\d{1,2}\s+[A-Za-z]+\s*:/.test(inner) ||
    /\b(?:page|site)\s+\d{1,2}\s+[A-Za-z]+/i.test(inner) ||
    BARE_CHECK_DATE.test(inner) ||
    /\b\d+\s*(?:[–-]\s*\d+\s+)?left\b/i.test(inner) ||
    /\b\d+\s+of\s+\d+\b/i.test(inner)
  );
}

function isCheckBit(clause) {
  const text = clause.trim();
  if (!text) return true;
  if (CHECK_BIT.test(text)) return true;
  if (/^\d{1,2}\s+[A-Za-z]+$/.test(text)) return true;
  if (BARE_CHECK_DATE.test(text)) return true;
  if (/\b\d+\s*(?:[–-]\s*\d+\s+)?left\b/i.test(text)) return true;
  if (/\b\d+\s+of\s+\d+\b/i.test(text)) return true;
  return CHECK_BIT_PHRASE.test(text);
}

function visitorBitsFromCheck(inner) {
  let rest = inner.trim();
  const prefixes = [
    /^(?:official\s+page|organiser(?:['’]s)?\s+(?:page|site))\s+\d{1,2}\s+[A-Za-z]+\s*:\s*/i,
    /^(?:eventbrite\s+availability|ticket calendar)\s*:\s*/i,
    /^\d{1,2}\s+[A-Za-z]+\s*:\s*/,
  ];
  for (const pattern of prefixes) rest = rest.replace(pattern, '');
  return rest
    .split(/\s*[;,]\s*/)
    .map((part) => part.trim())
    .filter((part) => part && !isCheckBit(part))
    .join(', ');
}

function mapParentheses(text, mapInner) {
  let out = '';
  let depth = 0;
  let buf = '';
  for (const ch of text) {
    if (ch === '(') {
      if (depth === 0) {
        out += buf;
        buf = '';
      } else buf += ch;
      depth += 1;
      continue;
    }
    if (ch === ')') {
      if (depth === 0) continue;
      depth -= 1;
      if (depth === 0) {
        out += mapInner(buf);
        buf = '';
      } else buf += ch;
      continue;
    }
    if (depth === 0) out += ch;
    else buf += ch;
  }
  return out;
}

function clauseIsCheckOnly(clause) {
  const text = clause.trim();
  if (!text) return true;
  if (/\b(?:bookable|sold out|limited|selling fast|next dates|runs|on sale|slots )\b/i.test(text) && !/\bcould not\b|\bnot checked\b|\bnot shown\b/i.test(text)) {
    return false;
  }
  return isCheckBit(text) || /\bcould not be read\b/i.test(text);
}

const ATTRIBUTION_LEAD =
  /\b(?:official|digi ?tickets|ticketsolve|ticket calendar|booking system|events listing|holiday-club|activities page|facebook post)\b/i;

/** Drop "Official page:" / "Ticket calendar 17 Dec:" and keep the visitor fact after the colon. */
function stripAttributionLead(text) {
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ':' && depth === 0) {
      const lead = text.slice(0, index);
      if (ATTRIBUTION_LEAD.test(lead)) return text.slice(index + 1).trim();
      return text;
    }
  }
  return text;
}

function rewriteAvailabilityNotes(text) {
  return stripAttributionLead(text)
    .replace(
      /slots from\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))\s+to\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))\s+were listed on the organiser(?:['’]s)? page on \d{1,2}\s+\w+\.?/gi,
      'Slots $1–$2; book ahead.',
    )
    .replace(/all listed performances showed ['']book now[''](?:\s+on\s+\d{1,2}\s+\w+)?/gi, 'All listed performances can be booked')
    .replace(
      /available on ticketsolve\s+\d{1,2}\s+\w+\s*\(([^)]*)\)/gi,
      (_, inner) => {
        const other = String(inner)
          .replace(/\bin-window\b/gi, '')
          .replace(/\bno new dates released\b/gi, '')
          .replace(/[;,\s]+/g, ' ')
          .trim();
        return other ? `Available. ${other.charAt(0).toUpperCase()}${other.slice(1)}` : 'Available';
      },
    )
    .replace(/\ball other (.+?) sold out/gi, 'The other $1 are sold out')
    .replace(/\bbookable on \d{1,2}\s+[A-Za-z]+/gi, 'bookable')
    .replace(/\bon sale on \d{1,2}\s+[A-Za-z]+/gi, 'On sale')
    .replace(/\bon \d{1,2}\s+Dec(?=\s+(?:Sat|Sun|Mon|Tue|Wed|Thu|Fri)\b)/gi, '')
    .replace(/^checked live on [^:]{0,90}:\s*/i, '')
    .replace(/\ball marked\s+(['"])([^'"]+)\1\s+but\s+bookable/gi, '$2, but bookable')
    .replace(/\s+showing\b(?=\s*[.;,]|$)/gi, '')
    .replace(/\b\d+\s+of\s+\d+\s+spaces\b/gi, 'spaces')
    .replace(/\blimited,?\s+spaces\b/gi, 'Limited spaces');
}

/**
 * Visitor availability. Drops our own check notes and keeps the status.
 * Parentheses are removed or rewritten whole, never cut in half.
 */
function stripCheckParens(text) {
  const extracted = [];
  const outer = mapParentheses(text, (inner) => {
    if (!parenHasCheck(inner)) return `(${inner})`;
    const fact = visitorBitsFromCheck(inner);
    if (fact) extracted.push(fact);
    return '';
  });
  return { outer, extracted };
}

export function cleanPublicAvailability(value) {
  const text = asString(value);
  if (!text) return '';
  const rewritten = rewriteAvailabilityNotes(text);
  const { outer, extracted } = stripCheckParens(rewritten);
  const kept = [];
  for (const sentence of splitSentences(outer)) {
    const clauses = sentence
      .split(/\s*;\s*/)
      .map((clause) => clause.trim())
      .filter((clause) => clause && !clauseIsCheckOnly(clause));
    if (clauses.length === 0) continue;
    kept.push(clauses.join('; '));
  }
  const pieces = [...kept, ...extracted]
    .map((piece) => finishPublicText(piece))
    .filter((piece) => piece && !/^general admission offer\.?$/i.test(piece));
  return pieces.join(' ');
}

function shortRunningOrder(when) {
  const first = when.split(/(?<=\.)\s+/)[0] || '';
  const clock = '(\\d{1,2}(?:[.:]\\d{2})?\\s*(?:am|pm))';
  const from = first.match(new RegExp(`from\\s+${clock}`, 'i'));
  const lights = first.match(new RegExp(`lights\\s+${clock}`, 'i'));
  const lantern = first.match(new RegExp(`lantern parade\\s+${clock}`, 'i'));
  const santa = first.match(new RegExp(`santa arrives by boat about\\s+${clock}`, 'i'));
  if (!from || !lights || !lantern || !santa || !/firework/i.test(first)) return '';
  return `Stalls and funfair from ${from[1]}, lights ${lights[1]}, lantern parade ${lantern[1]}, Santa by boat about ${santa[1]}, then fireworks.`;
}

function publishedCaveat(raw) {
  const dedicated = firstString(raw.caveat, raw.public_note, raw.visitor_note, raw.public);
  if (dedicated) return cleanPublicCaveat(dedicated);
  const cleaned = cleanPublicCaveat(asString(raw.facts));
  const order = shortRunningOrder(asString(raw.when));
  if (!order || /stalls and funfair/i.test(cleaned)) return cleaned;
  const source = `${asString(raw.when)}\n${asString(raw.availability)}`;
  const grotto =
    /grotto/i.test(source) && /sold out/i.test(source) && /book/i.test(source)
      ? 'Grotto sessions are bookable, though some are sold out.'
      : '';
  return [order, grotto, cleaned].filter(Boolean).join(' ');
}

function publishedAvailability(value) {
  return cleanPublicAvailability(value);
}

const CHECK_MONTH_NOTE = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

/**
 * Drop a dated check ("on 8 Dec", "as of 29 Nov") from a parenthesis that is
 * about whether something is bookable. Other parentheses are left as written.
 */
export function stripDatedCheckNotes(text) {
  const value = asString(text);
  if (!value) return '';
  return value
    .replace(/\(([^()]*)\)/g, (match, inner) => {
      if (!/\b(?:bookable|available|availability|on sale|sold out|pre-book)\b/i.test(inner)) return match;
      const next = inner
        .replace(new RegExp(`\\s+as of\\s+\\d{1,2}\\s+(?:${CHECK_MONTH_NOTE})\\b`, 'gi'), '')
        .replace(new RegExp(`\\s+on\\s+\\d{1,2}\\s+(?:${CHECK_MONTH_NOTE})\\b`, 'gi'), '')
        .replace(/\s{2,}/g, ' ')
        .trim();
      return next ? `(${next})` : '';
    })
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function priceFromText(text) {
  const from = text.match(/\bfrom\s+£\s*\d+(?:\.\d{2})?/i);
  if (from) return from[0].replace(/\s+/g, ' ').replace(/^from\b/i, 'From');
  const amount = text.match(/£\s*\d+(?:\.\d{2})?/);
  if (amount) return amount[0].replace(/\s+/g, '');
  if (/\bfree\b/i.test(text)) return 'Free';
  return '';
}

function textHas(text, words) {
  return words.some((word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text));
}

/** Same guess src/lib/weeks.ts uses when a week file omits tags or indoor. */
function inferDiscoveryTags(parts) {
  const text = parts.join('\n').toLowerCase();
  const indoorHit = textHas(text, ['indoor', 'museum', 'aquarium', 'gallery']);
  const parade = /\bparade\b/.test(text) && !text.includes('marine parade');
  const outdoorHit =
    textHas(text, ['outdoor', 'outdoors', 'woodland', 'woods', 'bandstand', 'in the woods']) ||
    parade ||
    (text.includes('seafront') && !indoorHit);
  const rainyHit = textHas(text, ['rainy-day', 'rainy day', 'rainy']);
  const festiveHit = textHas(text, [
    'christmas',
    'festive',
    'lantern',
    'santa',
    'elf',
    'grotto',
    'panto',
    'switch-on',
    'switch on',
  ]);
  const tags = [];
  if (indoorHit) tags.push('indoor');
  if (outdoorHit) tags.push('outdoor');
  if (rainyHit) tags.push('rainy-day');
  if (festiveHit) tags.push('festive');
  let indoor = null;
  if (indoorHit && !outdoorHit) indoor = true;
  else if (outdoorHit && !indoorHit) indoor = false;
  return { tags, indoor };
}

function extractTimes(text) {
  if (!text) return '';
  const clock = text.match(/\b\d{1,2}(?:[.:]\d{2})?\s*(?:am|pm)?\s*[–—-]\s*\d{1,2}(?:[.:]\d{2})?\s*(?:am|pm)\b/i);
  if (clock) return clock[0].replace(/\s+/g, ' ');
  const hours = text.match(/\b(?:[01]?\d|2[0-3]):[0-5]\d\s*[–—-]\s*(?:[01]?\d|2[0-3]):[0-5]\d\b/);
  return hours ? hours[0].replace(/\s+/g, ' ') : '';
}

function joinFields(record, keys) {
  return keys
    .map((key) => asString(record[key]))
    .filter(Boolean)
    .join('\n');
}

function boundKind(text, start) {
  const before = text.slice(Math.max(0, start - 16), start);
  if (/(?:^|\s)until\s+$/i.test(before) || /(?:^|\s)through\s+$/i.test(before) || /(?:^|\s)to\s+$/i.test(before)) {
    return 'end';
  }
  if (/(?:^|\s)from\s+$/i.test(before)) return 'start';
  return '';
}

function isDaily(text) {
  return /\b(daily|every\s+(?:day|evening|night|morning)|each\s+day|all\s+week|no\s+closed)\b/i.test(text);
}

function isWeekendsOnly(text) {
  return (
    /\bweekends?\b/i.test(text) ||
    /\bsaturdays?\s+and\s+sundays?\b/i.test(text) ||
    /\bsat(?:urday)?s?\s*\/\s*sun(?:day)?s?\b/i.test(text)
  );
}

function isRangeBetween(between) {
  if (/&|\band\b/i.test(between)) return false;
  return /[–—-]|\bto\b|\buntil\b|\bthrough\b/i.test(between);
}

/**
 * Dates named in schedule copy.
 * Month names win. A bare "Sat 5" is resolved inside the issue week.
 */
function extractMentions(text, weekStart, weekEnd) {
  const patterns = [
    new RegExp(
      `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*[–—-]\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_PATTERN})\\b(?:\\s+(\\d{4}))?`,
      'gi',
    ),
    new RegExp(
      `\\b(?:(${WEEKDAY_PATTERN})\\w*\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_PATTERN})\\b(?:\\s+(\\d{4}))?`,
      'gi',
    ),
    new RegExp(`\\b(${MONTH_PATTERN})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s+(\\d{4}))?`, 'gi'),
    new RegExp(`\\b(${WEEKDAY_PATTERN})\\w*\\s+(\\d{1,2})\\b(?!\\s*(?:st|nd|rd|th)?\\s*(?:${MONTH_PATTERN}))`, 'gi'),
  ];

  const found = [];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const spanStart = match.index ?? 0;
      const spanEnd = spanStart + match[0].length;
      if (pattern === patterns[0]) {
        const month = MONTHS[match[3].toLowerCase()];
        const startIso = dateFromParts(Number(match[1]), month, match[4], weekStart, weekEnd);
        const endIso = dateFromParts(Number(match[2]), month, match[4], weekStart, weekEnd);
        const firstEnd = spanStart + match[1].length;
        const secondStart = spanEnd - match[2].length - match[3].length - (match[4] ? match[4].length + 1 : 0);
        if (startIso) found.push({ start: spanStart, end: firstEnd, iso: startIso, bound: boundKind(text, spanStart) });
        if (endIso) found.push({ start: Math.max(spanStart, secondStart), end: spanEnd, iso: endIso, bound: '' });
        continue;
      }
      if (pattern === patterns[1]) {
        const month = MONTHS[match[3].toLowerCase()];
        const iso = dateFromParts(Number(match[2]), month, match[4], weekStart, weekEnd);
        if (iso) found.push({ start: spanStart, end: spanEnd, iso, bound: boundKind(text, spanStart) });
        continue;
      }
      if (pattern === patterns[2]) {
        const month = MONTHS[match[1].toLowerCase()];
        const iso = dateFromParts(Number(match[2]), month, match[3], weekStart, weekEnd);
        if (iso) found.push({ start: spanStart, end: spanEnd, iso, bound: boundKind(text, spanStart) });
        continue;
      }
      const weekday = WEEKDAYS[match[1].slice(0, 3).toLowerCase()];
      const iso = resolveBareDay(Number(match[2]), weekday, weekStart, weekEnd);
      if (iso) found.push({ start: spanStart, end: spanEnd, iso, bound: boundKind(text, spanStart) });
    }
  }

  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept = [];
  let coveredUntil = -1;
  for (const mention of found) {
    if (mention.start < coveredUntil) continue;
    kept.push(mention);
    coveredUntil = mention.end;
  }
  return kept;
}

function clipRange(start, end, weekStart, weekEnd) {
  if (!start || !end) return [];
  if (start > end) [start, end] = [end, start];
  if (start < weekStart) start = weekStart;
  if (end > weekEnd) end = weekEnd;
  if (start > end) return [];
  return eachDay(start, end);
}

function interpretSchedule(text, anchor, weekStart, weekEnd) {
  if (!text.trim()) return [];
  const mentions = extractMentions(text, weekStart, weekEnd);
  const daily = isDaily(text);
  const weekendsOnly = isWeekendsOnly(text);
  const fromBound = mentions.find((mention) => mention.bound === 'start');
  const untilBound = [...mentions].reverse().find((mention) => mention.bound === 'end');

  if (daily) {
    let start = weekStart;
    let end = weekEnd;
    if (fromBound) start = fromBound.iso;
    else if (anchor) start = anchor;
    if (untilBound) end = untilBound.iso;
    if (anchor && fromBound && anchor > start && anchor <= end) start = anchor;
    const days = clipRange(start, end, weekStart, weekEnd);
    return weekendsOnly ? days.filter(isWeekend) : days;
  }

  const days = new Set();
  for (let index = 0; index < mentions.length - 1; index += 1) {
    const between = text.slice(mentions[index].end, mentions[index + 1].start);
    if (!isRangeBetween(between)) continue;
    for (const iso of clipRange(mentions[index].iso, mentions[index + 1].iso, weekStart, weekEnd)) days.add(iso);
  }
  for (const mention of mentions) {
    if (mention.iso >= weekStart && mention.iso <= weekEnd) days.add(mention.iso);
  }
  let list = [...days].sort();
  if (weekendsOnly) list = list.filter(isWeekend);
  if (list.length > 0) return list;
  if (anchor && anchor >= weekStart && anchor <= weekEnd) return [anchor];
  return [];
}

function explicitDateList(value) {
  const source = Array.isArray(value) ? value : [value];
  return unique(source.map(asIsoDate).filter(Boolean)).sort();
}

/**
 * Prefer an explicit dates array. Otherwise expand day + schedule copy
 * and keep only the days that fall inside the issue week.
 */
function resolveDates(event, weekStart, weekEnd) {
  if (hasOwn(event, 'dates')) {
    const explicit = explicitDateList(event.dates);
    const inWeek = explicit.filter((date) => date >= weekStart && date <= weekEnd);
    if (explicit.length === 0) return { dates: [], outside: 0, keptOutside: false, source: 'dates' };
    if (inWeek.length === 0) return { dates: explicit, outside: 0, keptOutside: true, source: 'dates' };
    return { dates: inWeek, outside: explicit.length - inWeek.length, keptOutside: false, source: 'dates' };
  }

  const anchor = asIsoDate(event.day);
  const schedule = joinFields(event, ['when_label', 'when', 'when_short', 'times']);
  let dates = interpretSchedule(schedule, anchor, weekStart, weekEnd);
  let source = 'schedule';
  if (dates.length === 0) {
    dates = interpretSchedule(joinFields(event, ['text', 'blurb', 'description', 'summary']), anchor, weekStart, weekEnd);
    source = 'copy';
  }
  if (dates.length === 0) {
    dates = interpretSchedule(joinFields(event, ['facts', 'caveat']), '', weekStart, weekEnd);
    source = 'facts';
  }
  if (dates.length === 0 && anchor) {
    dates = [anchor];
    source = 'day';
  }
  return { dates, outside: 0, keptOutside: false, source };
}

function locationOf(raw) {
  const town = asString(raw.town);
  let area = asString(raw.area) || town;
  let place = firstString(raw.place, raw.venue, town, area);
  if (!place) {
    const title = firstString(raw.title, raw.name);
    const comma = title.lastIndexOf(',');
    if (comma !== -1) {
      const tail = title.slice(comma + 1).trim();
      if (tail && tail.length <= 80) place = tail;
    }
  }
  if (!area) area = place;
  return { area, place };
}

function composeCredit(credit, author, licence) {
  const given = asString(credit);
  if (given) return /^photo:/i.test(given) ? given : `Photo: ${given}`;
  if (author && licence) return `Photo: ${author} / ${licence}`;
  if (author) return `Photo: ${author}`;
  return '';
}

function imageFilename(id, weekStart) {
  const slug = slugify(id);
  return weekStart ? `${slug}-${weekStart}.webp` : `${slug}.webp`;
}

/** Remote image_url / image.url / img.url, or an image that is already local. */
function readImageRequest(raw) {
  const img = asRecord(raw.image || raw.img);
  const remoteRaw = firstString(raw.image_url, img.url);
  const remote = publishableUrl(remoteRaw);
  const localRaw = asString(img.src);
  const local = LOCAL_IMAGE.test(localRaw) ? localRaw : '';
  const author = firstString(img.author, img.artist);
  const licence = firstString(img.licence, img.lic);
  return {
    remote,
    local,
    alt: firstString(raw.image_alt, img.alt, raw.alt),
    credit: composeCredit(firstString(raw.image_credit, img.credit), author, licence),
    author,
    licence,
    licenceUrl: publishableUrl(firstString(img.licence_url, img.licurl)),
    sourcePage: publishableUrl(firstString(img.source_page, img.page)),
    width: asNumber(img.width),
    height: asNumber(img.height),
    emoji: firstString(raw.emoji, img.emoji),
    bg: safeHex(img.bg),
    droppedPhoto: Boolean(remoteRaw) && !remote,
  };
}

function imageRecord(picture, src, width, height) {
  const image = {
    src,
    width,
    height,
    alt: picture.alt,
    credit: picture.credit,
  };
  if (picture.author) image.author = picture.author;
  if (picture.licence) image.licence = picture.licence;
  if (picture.licenceUrl) image.licence_url = picture.licenceUrl;
  if (picture.sourcePage) image.source_page = picture.sourcePage;
  return pickKeys(image, IMAGE_KEYS);
}

async function defaultFetchImage(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': IMAGE_USER_AGENT,
      Accept: 'image/avif,image/webp,image/jpeg,image/png,image/*;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });
  return {
    ok: response.ok,
    status: response.status,
    contentType: response.headers.get('content-type') || '',
    bytes: Buffer.from(await response.arrayBuffer()),
  };
}

async function toWebp(bytes) {
  const sharp = (await import('sharp')).default;
  const rendered = await sharp(bytes, { failOn: 'none' })
    .rotate()
    .resize({ width: TARGET_WIDTH, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY, effort: 4 })
    .toBuffer({ resolveWithObject: true });
  const width = rendered.info.width || 0;
  const height = rendered.info.height || 0;
  if (!width || !height) throw new Error('could not read the image size');
  return { bytes: rendered.data, width, height };
}

async function downloadEventImage(url, fetchImage) {
  let result;
  try {
    result = await (fetchImage || defaultFetchImage)(url);
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : String(error));
  }
  if (!result || result.ok === false) {
    throw new Error(`${result?.status || 'request failed'} for ${url}`);
  }
  const type = asString(result.contentType).split(';')[0].trim().toLowerCase();
  if (type && !type.startsWith('image/')) throw new Error(`${type || 'not an image'} for ${url}`);
  const bytes = result.bytes;
  if (!bytes || bytes.length < 32) throw new Error(`empty image for ${url}`);
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error(`image is too large (${bytes.length} bytes) for ${url}`);
  return toWebp(bytes);
}

function applyTags(raw, parts) {
  const inferred = inferDiscoveryTags(parts);
  const explicit = Array.isArray(raw.tags)
    ? unique(raw.tags.map((tag) => asString(tag).toLowerCase()).filter(Boolean))
    : null;
  const indoor = typeof raw.indoor === 'boolean' ? raw.indoor : inferred.indoor;
  let tags = explicit ?? inferred.tags;
  if (indoor === true && !tags.includes('indoor')) tags = [...tags, 'indoor'];
  if (indoor === false) tags = tags.filter((tag) => tag !== 'indoor');
  return { tags, indoor };
}

function pickKeys(source, keys) {
  const out = {};
  for (const key of keys) {
    if (!hasOwn(source, key)) continue;
    const value = source[key];
    if (value === undefined || value === '') continue;
    if (value === null && key !== 'age_min' && key !== 'age_max') continue;
    out[key] = value;
  }
  return out;
}

function itemLabel(listName, index, raw) {
  const record = asRecord(raw);
  const name = firstString(record.title, record.name, record.id);
  return name ? `${listName}[${index}] (${name})` : `${listName}[${index}]`;
}

function normaliseEvent(raw, index, listName, weekStart, weekEnd, warnings, errors, strict) {
  const label = itemLabel(listName, index, raw);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push(`${label} must be an object.`);
    return null;
  }

  const name = firstString(raw.name, raw.title);
  let { area, place } = locationOf(raw);
  const when = asString(raw.when);
  const whenShort = asString(raw.when_short);
  const whenLabel = firstString(raw.when_label, when, whenShort);
  let times = asString(raw.times);
  if (!times && when && whenShort && whenLabel === when && whenShort !== whenLabel) times = whenShort;
  if (!times) {
    const clocks = extractTimes(whenLabel) || extractTimes(firstString(raw.blurb, raw.hook, raw.text));
    if (clocks && clocks !== whenLabel) times = clocks;
  }
  if (times === whenLabel) times = '';

  const blurb = stripDatedCheckNotes(firstString(raw.blurb, raw.hook, raw.description, raw.summary, raw.text));
  const caveat = publishedCaveat(raw);
  let booking = asString(raw.booking);
  if (!booking && /\bpre-book/i.test(`${blurb}\n${whenLabel}`)) booking = 'Pre-book';
  else if (!booking && /\bno booking\b/i.test(`${blurb}\n${whenLabel}`)) booking = 'No booking';

  let price = asString(raw.price);
  let priceDefaulted = false;
  if (!price && !strict) {
    price = priceFromText(`${blurb}\n${whenLabel}`);
    if (!price) {
      price = 'Check when you book';
      priceDefaulted = true;
    }
  }
  const priceBandIn = asString(raw.price_band);
  const priceTier = inferPriceTier(price, priceBandIn.toLowerCase());
  const priceBand = priceBandIn || (price ? defaultPriceBand(price, priceTier) : '');

  let ages = firstString(raw.ages, raw.age_range, raw.age);
  let ageDefaulted = false;
  if (!ages && !strict) {
    ages = 'All ages';
    ageDefaulted = true;
  }
  const inferredAge = inferAge(ages);
  const ageMin = hasOwn(raw, 'age_min') ? asNumber(raw.age_min) : inferredAge.age_min;
  const ageMax = hasOwn(raw, 'age_max') ? asNumber(raw.age_max) : inferredAge.age_max;

  const rawUrl = firstString(raw.url, raw.link);
  const url = publishableUrl(rawUrl);
  const resolved = resolveDates(raw, weekStart, weekEnd);
  const picture = readImageRequest(raw);
  const palette = PALETTE[index % PALETTE.length];
  const colour = safeHex(raw.colour ?? raw.color) || picture.bg || palette.colour;
  const accent = safeHex(raw.accent) || palette.accent;
  const tags = applyTags(raw, [name, blurb, caveat, place, ages, times]);
  const id = firstString(raw.id, raw.utm_content ? slugify(asString(raw.utm_content)) : '', name ? slugify(name) : '');

  const before = errors.length;
  if (!name) errors.push(`${label} is missing a title.`);
  if (!area && !place) {
    errors.push(
      listName === 'also_this_week'
        ? `${label} has no town. Also-this-week entries need a town so they can be mapped to an area.`
        : `${label} is missing a town.`,
    );
  }
  if (strict && !price) errors.push(`${label} is missing a price.`);
  if (strict && !ages) errors.push(`${label} is missing an age.`);
  if (!url) errors.push(rawUrl ? `${label} has an invalid url "${rawUrl}".` : `${label} is missing an http(s) url.`);
  if (errors.length > before) return null;

  if (priceDefaulted) warnings.push(`${label} has no price; set to "Check when you book".`);
  if (ageDefaulted) warnings.push(`${label} has no age; set to "All ages".`);
  const published = [name, blurb, caveat, booking, asString(raw.availability), times, whenLabel, price, ages].join('\n');
  if (INTERNAL_CAVEAT.test(published)) {
    warnings.push(`${label} has internal wording in the public copy (captcha, not checkable, third-party, or similar).`);
  }
  if (picture.droppedPhoto) warnings.push(`${label} image was dropped because its url is not http(s).`);
  if (resolved.outside > 0) {
    warnings.push(`${label} dropped ${resolved.outside} date(s) outside ${weekStart}..${weekEnd}.`);
  }
  if (resolved.keptOutside) {
    warnings.push(`${label} dates fall outside ${weekStart}..${weekEnd}; kept them unchanged.`);
  }
  if (resolved.dates.length === 0) warnings.push(`${label} has no dates.`);
  if (resolved.source === 'facts') warnings.push(`${label} dates were read from research notes.`);

  const address = extractPostalAddress(`${asString(raw.facts)}\n${caveat}`);
  let visitorCaveat = caveat;
  if (address && !POSTCODE.test(place)) {
    place = address;
    visitorCaveat = dropPlaceLine(caveat, address);
  }
  const event = {
    id,
    area,
    emoji: picture.emoji,
    colour,
    accent,
    name,
    when_label: whenLabel,
    dates: resolved.dates,
    times,
    place,
    price,
    price_band: priceBand,
    price_tier: priceTier,
    ages,
    age_min: ageMin,
    age_max: ageMax,
    booking,
    availability: publishedAvailability(raw.availability),
    blurb,
    caveat: visitorCaveat,
    url,
    tags: tags.tags,
  };
  if (raw.pick === true) event.pick = true;
  if (raw.featured === true) event.featured = true;
  if (typeof tags.indoor === 'boolean') event.indoor = tags.indoor;
  const status = firstString(raw.availability_status, raw.sales_status);
  if (schemaAvailability(status)) event.availability_status = status.trim();
  const verified = asString(raw.verified_on);
  if (verified) event.verified_on = verified;
  const coords = resolveEventCoords(raw, [name, place, area, asString(raw.town), asString(raw.venue)]);
  const unpinned = coords.lat == null || coords.lng == null;
  const unmapped = !coords.place?.hub;
  if (unpinned || unmapped) {
    const where = firstString(asString(raw.town), place, area) || 'this place';
    const problem = [unpinned ? 'no coordinates' : '', unmapped ? 'no area-hub mapping' : ''].filter(Boolean).join(' and ');
    warnings.push(
      `${label} ("${where}") has ${problem}. Add the town to src/data/areas.ts with a latitude, longitude, and hub.`,
    );
  } else if (coords.warning) warnings.push(`${label} ${coords.warning}`);
  if (coords.lat != null && coords.lng != null) {
    event.lat = coords.lat;
    event.lng = coords.lng;
  }
  const optional = readOptionalEventFields(raw, label);
  for (const warning of optional.warnings) warnings.push(warning);
  if (optional.fields.price_from != null) event.price_from = optional.fields.price_from;
  if (optional.fields.on_sale_date) event.on_sale_date = optional.fields.on_sale_date;
  if (optional.fields.publish_date) event.publish_date = optional.fields.publish_date;
  if (optional.fields.validFrom) event.validFrom = optional.fields.validFrom;
  if (optional.fields.performer.length === 1) event.performer = optional.fields.performer[0];
  else if (optional.fields.performer.length > 1) event.performer = optional.fields.performer;
  if (optional.fields.organiser) event.organiser = optional.fields.organiser;
  return { event: pickKeys(event, EVENT_KEYS), picture };
}

function dedupeIds(events, also, warnings) {
  const seen = new Set();
  const fix = (event, label) => {
    let id = event.id || 'event';
    if (!seen.has(id)) {
      seen.add(id);
      return { ...event, id };
    }
    let suffix = 2;
    while (seen.has(`${id}-${suffix}`)) suffix += 1;
    const next = `${id}-${suffix}`;
    warnings.push(`${label} id "${id}" is duplicated; renamed to "${next}".`);
    seen.add(next);
    return { ...event, id: next };
  };
  return {
    events: events.map((event, index) => fix(event, `events[${index}] (${event.name})`)),
    also_this_week: also.map((event, index) => fix(event, `also_this_week[${index}] (${event.name})`)),
  };
}

function earliestEventDay(input) {
  const days = [];
  for (const list of [input.events, input.also_this_week]) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const record = asRecord(raw);
      const day = asIsoDate(record.day);
      if (day) days.push(day);
      if (Array.isArray(record.dates)) {
        for (const date of record.dates) {
          const iso = asIsoDate(date);
          if (iso) days.push(iso);
        }
      }
    }
  }
  days.sort();
  return days[0] || '';
}

function readWindow(input, warnings, errors) {
  const meta = asRecord(input.meta);
  const windowText = asString(input.window);
  let start = '';
  let end = '';

  if (windowText) {
    const match = windowText.match(WINDOW);
    if (!match) {
      errors.push(`Invalid window "${windowText}". Expected YYYY-MM-DD..YYYY-MM-DD.`);
    } else {
      start = match[1];
      end = match[2];
      if (!isIsoDate(start)) errors.push(`window start ${start} is not a real calendar date.`);
      if (!isIsoDate(end)) errors.push(`window end ${end} is not a real calendar date.`);
      const metaStart = asString(meta.week_start);
      if (metaStart && metaStart !== start) {
        warnings.push(`meta.week_start ${metaStart} does not match window; using ${start}.`);
      }
    }
  } else {
    start = firstString(meta.week_start, input.week_start, meta.start, input.start, meta.monday, meta.from, input.from);
    end = firstString(meta.week_end, input.week_end, meta.end, input.end, meta.sunday, meta.to, input.to);
    if (isIsoDate(start) && !isIsoDate(end)) {
      end = addDays(start, 6);
      const day = weekdayOf(start);
      if (day === 1) warnings.push(`week_end omitted; ${start} is a Monday, so the week runs to Sunday ${end}.`);
      else if (day === 5) warnings.push(`week_end omitted; ${start} is a Friday, so the week runs to Thursday ${end}.`);
      else warnings.push(`week_end omitted; using ${end}, six days after ${start}.`);
    } else if (!isIsoDate(start) && !isIsoDate(end)) {
      const anchor = earliestEventDay(input);
      if (anchor) {
        const inferred = fridayThursdayContaining(anchor);
        start = inferred.start;
        end = inferred.end;
        warnings.push(`No window given; using Fri–Thu ${start} .. ${end} from the earliest event day ${anchor}.`);
      }
    }
    if (!isIsoDate(start)) {
      errors.push('week_start must be a real ISO date (YYYY-MM-DD), or set window, or include an event day so a Fri–Thu week can be used.');
    }
    if (!isIsoDate(end)) errors.push('week_end must be a real ISO date (YYYY-MM-DD).');
  }

  if (isIsoDate(start) && isIsoDate(end) && end < start) {
    errors.push(`week_end ${end} is before week_start ${start}.`);
  }
  return { weekStart: start, weekEnd: end };
}

function sortByFirstDate(events, weekStart) {
  return events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => {
      const featured = featuredFirst(a.event, b.event);
      if (featured) return featured;
      const aKey = a.event.dates?.[0] || weekStart;
      const bKey = b.event.dates?.[0] || weekStart;
      return aKey.localeCompare(bKey) || a.index - b.index;
    })
    .map((item) => item.event);
}

function buildMeta(input, weekStart, weekEnd) {
  const meta = asRecord(input.meta);
  const subject = firstString(meta.subject, input.subject, meta.title, meta.headline, input.title);
  const preheader = firstString(meta.preheader, input.preheader, meta.preview_text);
  const intro = firstString(meta.intro, meta.introduction, meta.standfirst, preheader);
  const preview = firstString(meta.preview, meta.preview_text, preheader, intro);
  const label = firstString(meta.label, input.label, meta.range_label, input.range_label, meta.week_label, input.week_label);
  const built = {
    newsletter: firstString(meta.newsletter, 'Little Weekender'),
    site: firstString(meta.site, 'https://littleweekender.co.uk'),
    week_start: weekStart,
    week_end: weekEnd,
    label,
    timezone: firstString(meta.timezone, 'Europe/London'),
    verified_on: firstString(meta.verified_on, input.verified_on),
    subject,
    preheader,
    intro,
    preview,
  };
  return pickKeys(built, META_KEYS);
}

function formatErrors(errors) {
  if (errors.length === 1) return errors[0];
  return `Invalid week file:\n${errors.map((error) => `- ${error}`).join('\n')}`;
}

export function serialiseWeek(week) {
  return `${JSON.stringify(week, null, 2)}\n`;
}

function imageGap(label, picture, allowMissingImages) {
  if (picture.local && !picture.remote) {
    if (!picture.alt) return { error: `${label} is missing image_alt.` };
    if (!picture.width || !picture.height) return { error: `${label} is missing image width and height.` };
    return { reuse: true };
  }
  if (!picture.remote) {
    if (allowMissingImages) return { skip: true };
    return { error: `${label} is missing image_url.` };
  }
  if (!picture.alt) return { error: `${label} is missing image_alt.` };
  return { download: true };
}

async function attachImages(items, listName, warnings, options) {
  const allowMissingImages = Boolean(options.allowMissingImages);
  const weekStart = asString(options.weekStart);
  const plan = [];
  const gaps = [];
  const errors = [];

  items.forEach((item, index) => {
    const label = `${listName}[${index}] (${item.event.name}${item.event.id ? `, ${item.event.id}` : ''})`;
    const gap = imageGap(label, item.picture, allowMissingImages);
    if (gap.error) {
      errors.push(gap.error);
      plan.push({ skip: true, event: item.event });
    } else if (gap.skip) {
      gaps.push(label);
      plan.push({ skip: true, event: item.event });
    } else {
      plan.push({ ...item, label, reuse: Boolean(gap.reuse) });
    }
  });

  if (gaps.length > 0) {
    warnings.push('WARNING: --allow-missing-images is set. These events have no image, so a blank card would be published:');
    for (const label of gaps) warnings.push(`WARNING: - ${label}`);
    warnings.push('WARNING: do not publish until each event has a photo. The site build fails on a missing image.');
  }
  if (errors.length > 0) return { events: [], images: [], errors };

  const images = [];
  const events = [];
  const settled = await Promise.all(
    plan.map(async (item) => {
      if (item.skip) return { event: item.event };
      if (item.reuse) {
        return {
          event: {
            ...item.event,
            image: imageRecord(item.picture, item.picture.local, item.picture.width, item.picture.height),
          },
        };
      }
      try {
        const webp = await downloadEventImage(item.picture.remote, options.fetchImage);
        const filename = imageFilename(item.event.id, weekStart);
        return {
          event: {
            ...item.event,
            image: imageRecord(item.picture, `/event-images/${filename}`, webp.width, webp.height),
          },
          file: { filename, bytes: webp.bytes },
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { error: `${item.label} image could not be downloaded (${message}).` };
      }
    }),
  );

  for (const item of settled) {
    if (item.error) errors.push(item.error);
    else {
      events.push(item.event);
      if (item.file) images.push(item.file);
    }
  }
  if (errors.length > 0) return { events: [], images: [], errors };
  return { events, images, errors };
}

/**
 * @param {unknown} input Parsed events.json or an existing week file.
 * @param {{ allowName?: boolean, allowMissingImages?: boolean, fetchImage?: (url: string) => Promise<{ ok?: boolean, status?: number, contentType?: string, bytes?: Buffer }> }} [options]
 * @returns {Promise<{ week: { meta: object, events: object[], also_this_week: object[] }, warnings: string[], images: { filename: string, bytes: Buffer }[] }>}
 */
export async function importWeek(input, options = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ImportWeekError('Input must be a JSON object.');
  }

  const warnings = [];
  const errors = [];
  const { weekStart, weekEnd } = readWindow(input, warnings, errors);
  const meta = isIsoDate(weekStart) && isIsoDate(weekEnd) ? buildMeta(input, weekStart, weekEnd) : null;
  if (meta && !meta.subject) errors.push('Missing subject.');

  if (!Array.isArray(input.events)) errors.push('Missing events array.');
  else if (input.events.length === 0) errors.push('Need at least 1 event.');
  if (input.also_this_week != null && !Array.isArray(input.also_this_week)) {
    errors.push('also_this_week must be an array.');
  }

  if (!meta || errors.length > 0) throw new ImportWeekError(formatErrors(errors));

  const events = [];
  input.events.forEach((raw, index) => {
    const result = normaliseEvent(raw, index, 'events', weekStart, weekEnd, warnings, errors, true);
    if (result) events.push(result);
  });

  const also = [];
  const alsoIn = Array.isArray(input.also_this_week) ? input.also_this_week : [];
  alsoIn.forEach((raw, index) => {
    const result = normaliseEvent(raw, index, 'also_this_week', weekStart, weekEnd, warnings, errors, false);
    if (result) also.push(result);
  });

  if (errors.length > 0) throw new ImportWeekError(formatErrors(errors));
  if (events.length === 0) throw new ImportWeekError('Need at least 1 event.');

  const deduped = dedupeIds(
    events.map((item) => item.event),
    also.map((item) => item.event),
    warnings,
  );
  const founderBlob = JSON.stringify({
    meta,
    events: events.map((item) => ({ ...item.event, picture: item.picture })),
    also_this_week: also.map((item) => ({ ...item.event, picture: item.picture })),
  });
  if (FOUNDER_NAME.test(founderBlob)) {
    if (!options.allowName) {
      throw new ImportWeekError(
        'Refusing to write: output contains a founder name (james / james palmer). Rephrase that mention, or pass --allow-name if it is intentional.',
      );
    }
    warnings.push('Output contains the founder name; kept because --allow-name was set.');
  }
  const featured = deduped.events.map((event, index) => ({ event, picture: events[index].picture }));
  const extras = deduped.also_this_week.map((event, index) => ({ event, picture: also[index].picture }));
  const imageOptions = { ...options, weekStart: meta.week_start };
  const featuredImages = await attachImages(featured, 'events', warnings, imageOptions);
  const extraImages = await attachImages(extras, 'also_this_week', warnings, imageOptions);
  const imageErrors = [...featuredImages.errors, ...extraImages.errors];
  if (imageErrors.length > 0) {
    throw new ImportWeekError(imageErrors.length === 1 ? imageErrors[0] : `Invalid week file:\n${imageErrors.map((error) => `- ${error}`).join('\n')}`);
  }

  const week = {
    meta,
    events: sortByFirstDate(featuredImages.events, meta.week_start),
    also_this_week: sortByFirstDate(extraImages.events, meta.week_start),
  };
  return { week, warnings, images: [...featuredImages.images, ...extraImages.images] };
}

export function formatSummary({ week, warnings, outputPath, dryRun }) {
  const lines = [
    `Week: ${week.meta.week_start} .. ${week.meta.week_end} (${formatWeekRange(week.meta.week_start, week.meta.week_end, week.meta.label || '')})`,
    `Subject: ${week.meta.subject}`,
    `Events: ${week.events.length}`,
    `Also this week: ${week.also_this_week.length}`,
    `Output: ${outputPath}`,
  ];
  if (warnings.length > 0) {
    lines.push('Warnings:');
    for (const warning of warnings) lines.push(`- ${warning}`);
  } else {
    lines.push('Warnings: none');
  }
  lines.push(dryRun ? 'Dry run: no file written.' : `Wrote ${outputPath}`);
  return lines.join('\n');
}

export function parseArgs(argv) {
  const args = { input: '', out: '', dryRun: false, allowName: false, allowMissingImages: false, help: false };
  const positionals = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--dry-run') args.dryRun = true;
    else if (token === '--allow-name') args.allowName = true;
    else if (token === '--allow-missing-images') args.allowMissingImages = true;
    else if (token === '--help' || token === '-h') args.help = true;
    else if (token === '--out') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) throw new ImportWeekError('Missing path after --out.');
      args.out = value;
      index += 1;
    } else if (token.startsWith('--out=')) {
      args.out = token.slice('--out='.length);
      if (!args.out) throw new ImportWeekError('Missing path after --out.');
    } else if (token.startsWith('-')) {
      throw new ImportWeekError(`Unknown option "${token}".`);
    } else positionals.push(token);
  }
  if (positionals.length > 1) throw new ImportWeekError('Expected one input file.');
  args.input = positionals[0] || '';
  return args;
}

function readJson(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') throw new ImportWeekError(`File not found: ${file}`);
    throw new ImportWeekError(`Could not read ${file}: ${error.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new ImportWeekError(`Could not parse JSON in ${file}: ${error.message}`);
  }
}

function defaultOutput(weekStart) {
  return path.join('src', 'data', 'weeks', `${weekStart}.json`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.input) {
    console.error(USAGE);
    process.exit(args.help ? 0 : 1);
  }
  const input = readJson(args.input);
  const { week, warnings, images } = await importWeek(input, {
    allowName: args.allowName,
    allowMissingImages: args.allowMissingImages,
  });
  const outputPath = args.out || defaultOutput(week.meta.week_start);
  if (!args.dryRun) {
    const imageRoot = path.resolve('public/event-images');
    fs.mkdirSync(imageRoot, { recursive: true });
    for (const image of images) {
      fs.writeFileSync(path.join(imageRoot, image.filename), image.bytes);
    }
    fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
    fs.writeFileSync(outputPath, serialiseWeek(week));
  }
  const loud = warnings.filter((warning) => warning.startsWith('WARNING:'));
  if (loud.length > 0) console.error(loud.join('\n'));
  console.log(formatSummary({ week, warnings, outputPath, dryRun: args.dryRun }));
}

function invokedDirectly() {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry) === fileURLToPath(import.meta.url);
}

if (invokedDirectly()) {
  try {
    await main();
  } catch (error) {
    if (error instanceof ImportWeekError) console.error(`import-week: ${error.message}`);
    else console.error(error);
    process.exit(1);
  }
}
