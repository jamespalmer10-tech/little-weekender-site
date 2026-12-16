/**
 * Client-safe referral helpers. Share links, the reward ladder, and the
 * public leaderboard shape live here so the pages and the Netlify functions
 * stay in step. Nothing in this file talks to Brevo.
 */

export const SITE = 'https://littleweekender.co.uk';

/** 32 characters, so a random byte masked with 31 is unbiased. No 0/O/1/I/l. */
export const REFERRAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{7,8}$/;

export const PRIVACY_LINE =
  'If you sign up through a friend’s personal link, we record that they referred you so we can thank them. We do not tell them your email address. If you share your own link, we keep a count of confirmed sign-ups and use it only to send you the rewards we have promised. Postal addresses for sticker packs are used only to post the pack.';

export interface RewardTier {
  at: number;
  id: string;
  name: string;
  detail: string;
  href: string;
}

export const TIERS: readonly RewardTier[] = [
  {
    at: 1,
    id: 'activity-pack',
    name: 'Activity Pack',
    detail: 'A printable Norfolk Family Activity Pack',
    href: '/rewards/norfolk-family-activity-pack.pdf',
  },
  {
    at: 3,
    id: 'secret-list',
    name: 'The Secret List',
    detail: 'Hidden gems, parking, tide times and quieter playgrounds',
    href: '/rewards/secret-list/',
  },
  {
    at: 5,
    id: 'stickers',
    name: 'Sticker Set',
    detail: 'A Little Weekender sticker set, posted to a UK address',
    href: '',
  },
  {
    at: 10,
    id: 'monthly-draw',
    name: 'Monthly Family-Ticket Draw',
    detail: 'Entry into the monthly draw for a donated family day out',
    href: '',
  },
  {
    at: 25,
    id: 'season-draw',
    name: 'Quarterly Season-Pass Draw',
    detail: 'Entry into the quarterly draw for a season pass',
    href: '',
  },
];

export interface TierStatus {
  at: number;
  name: string;
  detail: string;
  reached: boolean;
}

export interface LeaderboardEntry {
  name: string;
  count: number;
  town?: string;
  link?: string;
}

export interface PersonalShare {
  url: string;
  whatsapp: string;
  email: string;
}

export function isValidReferralCode(value: string): boolean {
  return CODE_RE.test(value);
}

export function normaliseReferralCode(value: string): string {
  const code = value.trim().toUpperCase();
  return isValidReferralCode(code) ? code : '';
}

/** Pull a code out of a typed code or a pasted subscribe link. */
export function codeFromInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const fromQuery = url.searchParams.get('code') ?? url.searchParams.get('ref') ?? '';
    const fromQueryCode = normaliseReferralCode(fromQuery);
    if (fromQueryCode) return fromQueryCode;
  } catch {
    // Not a URL. Fall through to the raw code.
  }
  return normaliseReferralCode(trimmed);
}

export function generateReferralCode(length = 8): string {
  const size = length === 7 ? 7 : 8;
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < size; i++) out += REFERRAL_ALPHABET[bytes[i] & 31];
  return out;
}

export function referralUrl(code: string): string {
  return `${SITE}/subscribe/?ref=${encodeURIComponent(code)}`;
}

export function trackedSubscribeUrl(ref: string, source: 'whatsapp' | 'email', content: string): string {
  const url = new URL(`${SITE}/subscribe/`);
  url.searchParams.set('ref', ref);
  url.searchParams.set('utm_source', source);
  url.searchParams.set('utm_medium', 'share');
  url.searchParams.set('utm_campaign', 'referral');
  url.searchParams.set('utm_content', content);
  return url.toString();
}

export function whatsappMessage(signupUrl: string): string {
  return `I thought you might like this — Little Weekender is a free email of things to do with kids (0–10) in Norfolk, every Thursday evening. Days out, events and rainy-day ideas. Sign up here: ${signupUrl}`;
}

export function emailShareParts(signupUrl: string): { subject: string; body: string } {
  return {
    subject: 'A free Norfolk family email, every Thursday evening',
    body: `Hi,\n\nI thought you might like Little Weekender. It’s a free email of things to do with children aged 0–10 in Norfolk, every Thursday evening — days out, events and rainy-day ideas.\n\nYou can sign up here:\n${signupUrl}\n\n(I use it myself.)`,
  };
}

export function whatsappShareUrl(signupUrl: string): string {
  return `https://wa.me/?text=${encodeURIComponent(whatsappMessage(signupUrl))}`;
}

export function emailShareUrl(signupUrl: string): string {
  const { subject, body } = emailShareParts(signupUrl);
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function personalShare(code: string, content: 'thank-you' | 'refer'): PersonalShare {
  return {
    url: referralUrl(code),
    whatsapp: whatsappShareUrl(trackedSubscribeUrl(code, 'whatsapp', content)),
    email: emailShareUrl(trackedSubscribeUrl(code, 'email', content)),
  };
}

export function progressNudge(count: number): string {
  if (count <= 0) return 'Send it to one friend and the activity pack is yours.';
  if (count === 1) return 'You’ve referred 1. Two more and you’ll get The Secret List.';
  if (count === 2) return 'You’ve referred 2. One more for The Secret List.';
  if (count === 3 || count === 4) return `You’ve referred ${count}. At 5, a sticker set comes in the post.`;
  if (count >= 5 && count <= 9) return `You’ve referred ${count}. At 10, you’re in the monthly family-ticket draw.`;
  if (count >= 10 && count <= 24) {
    return `You’ve referred ${count}. You’re in the monthly draw. At 25, you’re in the season-pass draw too.`;
  }
  return `You’ve referred ${count}. You’re in both draws — thank you for spreading the word.`;
}

export function tiersFor(count: number): TierStatus[] {
  return TIERS.map((tier) => ({
    at: tier.at,
    name: tier.name,
    detail: tier.detail,
    reached: count >= tier.at,
  }));
}

export function parseCount(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

export function parseOptIn(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const flag = value.trim().toLowerCase();
    return flag === 'true' || flag === 'yes' || flag === '1' || flag === 'on';
  }
  return false;
}

export function sanitiseLabel(value: string, max = 40): string {
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sliced = Array.from(cleaned).slice(0, max).join('');
  if (!sliced || sliced.includes('@') || !/[\p{L}\p{N}]/u.test(sliced)) return '';
  return sliced;
}

export function publicFirstName(value: string): string {
  return sanitiseLabel(value, 40);
}

export function sanitiseHttpUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 300) return '';
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return '';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
  if (url.username || url.password) return '';
  const host = url.hostname.toLowerCase();
  if (!host || host.length > 253) return '';
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return '';
  return url.toString();
}

export function leaderboardName(displayName: string, firstName: string): string {
  return sanitiseLabel(displayName, 40) || sanitiseLabel(firstName, 40) || 'A Norfolk family';
}

export function toPublicReferrer(attributes: Record<string, unknown>, threshold: number): LeaderboardEntry | null {
  if (!parseOptIn(attr(attributes, 'LEADERBOARD_OPT_IN'))) return null;
  const count = parseCount(attr(attributes, 'REFERRAL_COUNT'));
  if (count < threshold) return null;
  const name = leaderboardName(
    stringAttr(attributes, 'LEADERBOARD_NAME'),
    stringAttr(attributes, 'FIRSTNAME'),
  );
  const town = sanitiseLabel(stringAttr(attributes, 'LEADERBOARD_TOWN'), 40);
  const link = sanitiseHttpUrl(stringAttr(attributes, 'LEADERBOARD_LINK'));
  const entry: LeaderboardEntry = { name, count };
  if (town) entry.town = town;
  if (link) entry.link = link;
  return entry;
}

export function sortReferrers(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'en-GB'));
}

export function resolveThreshold(raw: string | null, envValue: string): number {
  const source = raw != null && raw.trim() !== '' ? raw : envValue;
  if (!source || !source.trim()) return 3;
  const n = Number(source);
  if (!Number.isFinite(n)) return 3;
  return Math.min(100, Math.max(1, Math.floor(n)));
}

export function resolveLimit(raw: string | null): number {
  if (raw == null || raw.trim() === '') return 50;
  const n = Number(raw);
  if (!Number.isFinite(n)) return 50;
  return Math.min(50, Math.max(1, Math.floor(n)));
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface LeaderboardDocument {
  contentType: string;
  body: string;
}

export function renderLeaderboard(
  entries: LeaderboardEntry[],
  threshold: number,
  format: string,
  generatedAt: string,
  limit = 50,
): LeaderboardDocument {
  const referrers = sortReferrers(entries).slice(0, limit);
  if (format === 'html') {
    return { contentType: 'text/html; charset=utf-8', body: leaderboardHtml(referrers, threshold) };
  }
  if (format === 'md' || format === 'markdown') {
    return { contentType: 'text/markdown; charset=utf-8', body: leaderboardMarkdown(referrers, threshold) };
  }
  return {
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(
      {
        ok: true,
        title: 'Top Norfolk Referrers',
        threshold,
        generatedAt,
        referrers,
      },
      null,
      2,
    ),
  };
}

export function attr(attributes: Record<string, unknown> | undefined, key: string): unknown {
  if (!attributes) return undefined;
  if (Object.prototype.hasOwnProperty.call(attributes, key)) return attributes[key];
  const found = Object.keys(attributes).find((name) => name.toLowerCase() === key.toLowerCase());
  return found ? attributes[found] : undefined;
}

function stringAttr(attributes: Record<string, unknown>, key: string): string {
  const value = attr(attributes, key);
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

function leaderboardHtml(entries: LeaderboardEntry[], threshold: number): string {
  const intro = `Families who asked to be named, with at least ${threshold} confirmed referrals.`;
  if (!entries.length) {
    return `<section>\n  <h2>Top Norfolk Referrers</h2>\n  <p>${escapeHtml(intro)}</p>\n  <p>No one has joined the list yet.</p>\n</section>\n`;
  }
  const items = entries
    .map((entry) => {
      const who = entry.link
        ? `<a href="${escapeHtml(entry.link)}" rel="noopener noreferrer">${escapeHtml(entry.name)}</a>`
        : escapeHtml(entry.name);
      const town = entry.town ? `, ${escapeHtml(entry.town)}` : '';
      const label = entry.count === 1 ? 'referral' : 'referrals';
      return `    <li>${who}${town} — ${entry.count} ${label}</li>`;
    })
    .join('\n');
  return `<section>\n  <h2>Top Norfolk Referrers</h2>\n  <p>${escapeHtml(intro)}</p>\n  <ol>\n${items}\n  </ol>\n</section>\n`;
}

function mdText(value: string): string {
  return value.replace(/[<>[\]]/g, '');
}

function leaderboardMarkdown(entries: LeaderboardEntry[], threshold: number): string {
  const lines = [
    '## Top Norfolk Referrers',
    '',
    `Families who asked to be named, with at least ${threshold} confirmed referrals.`,
    '',
  ];
  if (!entries.length) {
    lines.push('No one has joined the list yet.');
    lines.push('');
    return lines.join('\n');
  }
  entries.forEach((entry, index) => {
    const who = entry.link
      ? `[${mdText(entry.name)}](${entry.link.replace(/\)/g, '%29')})`
      : mdText(entry.name);
    const town = entry.town ? `, ${mdText(entry.town)}` : '';
    const label = entry.count === 1 ? 'referral' : 'referrals';
    lines.push(`${index + 1}. ${who}${town} — ${entry.count} ${label}`);
  });
  lines.push('');
  return lines.join('\n');
}
