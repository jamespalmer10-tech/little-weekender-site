import {
  attr,
  generateReferralCode,
  normaliseReferralCode,
  parseCount,
  parseOptIn,
  publicFirstName,
  referralUrl,
  sanitiseHttpUrl,
  sanitiseLabel,
  tiersFor,
  toPublicReferrer,
  type LeaderboardEntry,
  type TierStatus,
} from '../../../src/lib/referral.ts';
import {
  decideCredit,
  formatCreditLog,
  isCreditedFlag,
  isDisposableEmail,
  parseCreditLog,
} from '../../../src/lib/referral-credit.ts';
import { readEnv } from './http.ts';

export const BREVO_API = 'https://api.brevo.com/v3';

export class BrevoError extends Error {
  status: number;

  constructor(status: number) {
    super(`Brevo request failed (${status})`);
    this.name = 'BrevoError';
    this.status = status;
  }
}

export interface BrevoContact {
  email?: string;
  id?: number;
  listIds?: number[];
  createdAt?: string;
  attributes?: Record<string, unknown>;
}

export interface PublicStatus {
  code: string;
  firstName: string;
  count: number;
  tiers: TierStatus[];
  referralUrl: string;
  leaderboardOptIn: boolean;
  leaderboardDisplayName: string;
  leaderboardTown: string;
  leaderboardLink: string;
}

const locks = new Set<string>();

export function resetBrevoRuntime(): void {
  locks.clear();
}

export function readListId(): number | null {
  const raw = readEnv('BREVO_LIST_ID');
  if (!raw) return null;
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function isConfirmedMembership(input: {
  eventName: string;
  eventListIds: number[];
  contactListIds: number[];
  configuredListId: number | null;
}): boolean {
  const { eventName, eventListIds, contactListIds, configuredListId } = input;
  if (configuredListId) {
    if (contactListIds.includes(configuredListId)) return true;
    return eventName === 'listaddition' && eventListIds.includes(configuredListId);
  }
  if (eventName === 'listaddition') return true;
  return contactListIds.length > 0;
}

async function brevoFetch(path: string, init?: RequestInit): Promise<Response> {
  const key = readEnv('BREVO_API_KEY');
  return fetch(`${BREVO_API}${path}`, {
    ...init,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': key,
      ...(init?.headers ?? {}),
    },
  });
}

export async function getContact(email: string): Promise<BrevoContact | null> {
  const res = await brevoFetch(`/contacts/${encodeURIComponent(email)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new BrevoError(res.status);
  return (await res.json()) as BrevoContact;
}

export async function updateAttributes(email: string, attributes: Record<string, unknown>): Promise<void> {
  const send = async (payload: Record<string, unknown>) =>
    brevoFetch(`/contacts/${encodeURIComponent(email)}`, {
      method: 'PUT',
      body: JSON.stringify({ attributes: payload }),
    });

  const res = await send(attributes);
  if (res.ok) return;
  if (res.status === 400 && Object.prototype.hasOwnProperty.call(attributes, 'REFERRAL_CREDIT_LOG')) {
    const text = await res.text();
    if (/attribute/i.test(text)) {
      const rest = { ...attributes };
      delete rest.REFERRAL_CREDIT_LOG;
      if (Object.keys(rest).length === 0) return;
      const retry = await send(rest);
      if (retry.ok) return;
      console.error(`brevo update failed (${retry.status})`);
      throw new BrevoError(retry.status);
    }
  }
  console.error(`brevo update failed (${res.status})`);
  throw new BrevoError(res.status);
}

export async function findByReferralCode(code: string): Promise<BrevoContact | null> {
  const safe = normaliseReferralCode(code);
  if (!safe) return null;
  const filter = `equals(REFERRAL_CODE,"${safe}")`;
  const res = await brevoFetch(`/contacts?limit=2&offset=0&filter=${encodeURIComponent(filter)}`);
  if (res.status === 400) return scanForCode(safe);
  if (!res.ok) throw new BrevoError(res.status);
  const data = (await res.json()) as { contacts?: BrevoContact[] };
  const contacts = Array.isArray(data.contacts) ? data.contacts : [];
  return (
    contacts.find(
      (contact) => normaliseReferralCode(stringOf(attr(contact.attributes, 'REFERRAL_CODE'))) === safe,
    ) ?? null
  );
}

export async function listLeaderboardContacts(): Promise<BrevoContact[]> {
  const filters = [
    'equals(LEADERBOARD_OPT_IN,true)',
    'equals(LEADERBOARD_OPT_IN,"true")',
    'equals(LEADERBOARD_OPT_IN,"yes")',
  ];
  let sawSuccess = false;
  for (const filter of filters) {
    const page = await filterContacts(filter);
    if (!page) continue;
    sawSuccess = true;
    if (page.length > 0) return page;
  }
  if (sawSuccess) return [];
  return scanAll();
}

export function toPublicStatus(contact: BrevoContact): PublicStatus | null {
  const attributes = contact.attributes ?? {};
  const code = normaliseReferralCode(stringOf(attr(attributes, 'REFERRAL_CODE')));
  if (!code) return null;
  const count = parseCount(attr(attributes, 'REFERRAL_COUNT'));
  return {
    code,
    firstName: publicFirstName(stringOf(attr(attributes, 'FIRSTNAME'))),
    count,
    tiers: tiersFor(count),
    referralUrl: referralUrl(code),
    leaderboardOptIn: parseOptIn(attr(attributes, 'LEADERBOARD_OPT_IN')),
    leaderboardDisplayName: sanitiseLabel(stringOf(attr(attributes, 'LEADERBOARD_NAME')), 40),
    leaderboardTown: sanitiseLabel(stringOf(attr(attributes, 'LEADERBOARD_TOWN')), 40),
    leaderboardLink: sanitiseHttpUrl(stringOf(attr(attributes, 'LEADERBOARD_LINK'))),
  };
}

export async function lookupStatus(code: string): Promise<PublicStatus | null> {
  const contact = await findByReferralCode(code);
  if (!contact) return null;
  return toPublicStatus(contact);
}

export async function saveLeaderboardPrefs(
  code: string,
  prefs: { optIn: boolean; name: string; town: string; link: string },
): Promise<PublicStatus | null> {
  const contact = await findByReferralCode(code);
  if (!contact?.email) return null;
  await updateAttributes(contact.email, {
    LEADERBOARD_OPT_IN: prefs.optIn,
    LEADERBOARD_NAME: prefs.name,
    LEADERBOARD_TOWN: prefs.town,
    LEADERBOARD_LINK: prefs.link,
  });
  const fresh = await getContact(contact.email);
  return fresh ? toPublicStatus(fresh) : null;
}

export async function leaderboardEntries(threshold: number): Promise<LeaderboardEntry[]> {
  const contacts = await listLeaderboardContacts();
  const entries: LeaderboardEntry[] = [];
  for (const contact of contacts) {
    const entry = toPublicReferrer(contact.attributes ?? {}, threshold);
    if (entry) entries.push(entry);
  }
  return entries;
}

export interface CreditResult {
  credited: boolean;
  reason: string;
  code: string;
}

/**
 * Assign a code if needed and, when the contact is on the confirmed list,
 * credit a stored REFERRED_BY once. The referrer code is read from Brevo,
 * not from the webhook body.
 */
export async function processConfirmedContact(
  emailRaw: string,
  source: { eventName: string; eventListIds: number[] },
): Promise<CreditResult> {
  const email = emailRaw.trim().toLowerCase();
  if (locks.has(email)) return { credited: false, reason: 'in-flight', code: '' };
  locks.add(email);
  try {
    const contact = await getContact(email);
    if (!contact?.email) throw new BrevoError(404);
    const confirmed = isConfirmedMembership({
      eventName: source.eventName,
      eventListIds: source.eventListIds,
      contactListIds: contact.listIds ?? [],
      configuredListId: readListId(),
    });
    return await settleContact(contact, confirmed);
  } finally {
    locks.delete(email);
  }
}

export async function subscribeContact(input: {
  email: string;
  firstName: string;
  referredBy: string;
  origin: string;
}): Promise<{ code: string; credited: boolean }> {
  const email = input.email.trim().toLowerCase();
  const existing = await getContact(email);
  if (existing) {
    const code = await ensureCode(existing);
    return { code, credited: false };
  }

  const code = await uniqueCode();
  const referredBy = normaliseReferralCode(input.referredBy);
  const attributes: Record<string, unknown> = {
    REFERRAL_CODE: code,
    REFERRAL_COUNT: 0,
  };
  const firstName = sanitiseLabel(input.firstName, 40);
  if (firstName) attributes.FIRSTNAME = firstName;
  if (referredBy && referredBy !== code) attributes.REFERRED_BY = referredBy;

  const listId = readListId();
  const doubleOptIn = readEnv('BREVO_DOUBLE_OPT_IN').toLowerCase() !== 'false';
  const template = Number(readEnv('BREVO_DOI_TEMPLATE_ID'));
  if (doubleOptIn && listId && Number.isInteger(template) && template > 0) {
    const res = await brevoFetch('/contacts/doubleOptinConfirmation', {
      method: 'POST',
      body: JSON.stringify({
        email,
        attributes,
        includeListIds: [listId],
        templateId: template,
        redirectionUrl: `${input.origin}/thank-you/?code=${encodeURIComponent(code)}`,
      }),
    });
    if (res.ok) {
      await persistCodeIfMissing(email, attributes);
      return { code, credited: false };
    }
    const text = await res.text();
    if (!(res.status === 400 && /duplicate/i.test(text))) throw new BrevoError(res.status);
  }

  const created = await createContact(email, attributes, listId ? [listId] : undefined);
  if (created === 'duplicate') {
    const again = await getContact(email);
    const saved = again ? await ensureCode(again) : code;
    return { code: saved || code, credited: false };
  }

  if (!doubleOptIn) {
    const result = await processConfirmedContact(email, {
      eventName: 'listaddition',
      eventListIds: listId ? [listId] : [],
    });
    return { code: result.code || code, credited: result.credited };
  }
  return { code, credited: false };
}

async function settleContact(contact: BrevoContact, confirmed: boolean): Promise<CreditResult> {
  const email = contact.email ?? '';
  const existingCode = normaliseReferralCode(stringOf(attr(contact.attributes, 'REFERRAL_CODE')));
  const code = existingCode || (await uniqueCode());
  const referredBy = normaliseReferralCode(stringOf(attr(contact.attributes, 'REFERRED_BY')));
  const base = codeAttributes(contact, existingCode, code);

  if (!confirmed) {
    if (Object.keys(base).length) await updateAttributes(email, base);
    return { credited: false, reason: 'not-confirmed', code };
  }

  if (isCreditedFlag(attr(contact.attributes, 'REFERRAL_CREDITED'))) {
    if (Object.keys(base).length) await updateAttributes(email, base);
    return { credited: false, reason: 'already-processed', code };
  }

  const referrer = referredBy ? await findByReferralCode(referredBy) : null;
  const decision = decideCredit({
    email,
    ownCode: code,
    referredBy,
    referrerEmail: referrer?.email ?? '',
    referrerFound: Boolean(referrer?.email),
    alreadyProcessed: false,
    createdAtMs: parseTime(contact.createdAt),
    nowMs: Date.now(),
    recentCreditMs: parseCreditLog(attr(referrer?.attributes, 'REFERRAL_CREDIT_LOG')),
    disposable: isDisposableEmail(email),
  });

  if (decision.action === 'credit' && referrer?.email) {
    await updateAttributes(email, { ...base, REFERRAL_CREDITED: true });
    await incrementReferrer(referrer.email);
    return { credited: true, reason: decision.reason, code };
  }

  if (decision.action === 'reject' || decision.action === 'hold') {
    await updateAttributes(email, { ...base, REFERRAL_CREDITED: true });
    if (decision.action === 'hold') {
      console.warn(`referral held for review (${decision.reason}) referredBy=${referredBy}`);
    }
    return { credited: false, reason: decision.reason, code };
  }

  if (Object.keys(base).length) await updateAttributes(email, base);
  return { credited: false, reason: decision.reason, code };
}

async function ensureCode(contact: BrevoContact): Promise<string> {
  const email = contact.email ?? '';
  const existingCode = normaliseReferralCode(stringOf(attr(contact.attributes, 'REFERRAL_CODE')));
  const code = existingCode || (await uniqueCode());
  const attributes = codeAttributes(contact, existingCode, code);
  if (email && Object.keys(attributes).length) await updateAttributes(email, attributes);
  return code;
}

function codeAttributes(
  contact: BrevoContact,
  existingCode: string,
  code: string,
): Record<string, unknown> {
  const attributes: Record<string, unknown> = {};
  if (!existingCode) attributes.REFERRAL_CODE = code;
  if (missingCount(attr(contact.attributes, 'REFERRAL_COUNT'))) attributes.REFERRAL_COUNT = 0;
  return attributes;
}

async function incrementReferrer(email: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const fresh = await getContact(email);
    if (!fresh) throw new BrevoError(404);
    const before = parseCount(attr(fresh.attributes, 'REFERRAL_COUNT'));
    const stamps = parseCreditLog(attr(fresh.attributes, 'REFERRAL_CREDIT_LOG'));
    const now = Date.now();
    try {
      await updateAttributes(email, {
        REFERRAL_COUNT: before + 1,
        REFERRAL_CREDIT_LOG: formatCreditLog([...stamps, now], now),
      });
      return;
    } catch (error) {
      const after = await getContact(email);
      if (parseCount(attr(after?.attributes, 'REFERRAL_COUNT')) > before) return;
      if (attempt === 2) throw error;
    }
  }
}

async function uniqueCode(): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateReferralCode(8);
    const found = await findByReferralCode(code);
    if (!found) return code;
  }
  throw new BrevoError(409);
}

async function createContact(
  email: string,
  attributes: Record<string, unknown>,
  listIds?: number[],
): Promise<'created' | 'duplicate'> {
  const body: Record<string, unknown> = { email, attributes, updateEnabled: false };
  if (listIds?.length) body.listIds = listIds;
  const res = await brevoFetch('/contacts', { method: 'POST', body: JSON.stringify(body) });
  if (res.ok) return 'created';
  if (res.status === 400) {
    const text = await res.text();
    if (/duplicate/i.test(text)) return 'duplicate';
  }
  console.error(`brevo create failed (${res.status})`);
  throw new BrevoError(res.status);
}

async function persistCodeIfMissing(email: string, attributes: Record<string, unknown>): Promise<void> {
  const saved = await getContact(email);
  if (!saved) return;
  if (normaliseReferralCode(stringOf(attr(saved.attributes, 'REFERRAL_CODE')))) return;
  await updateAttributes(email, attributes);
}

async function filterContacts(filter: string): Promise<BrevoContact[] | null> {
  const all: BrevoContact[] = [];
  let offset = 0;
  const limit = 50;
  for (let page = 0; page < 20; page++) {
    const res = await brevoFetch(
      `/contacts?limit=${limit}&offset=${offset}&sort=desc&filter=${encodeURIComponent(filter)}`,
    );
    if (res.status === 400) return null;
    if (!res.ok) throw new BrevoError(res.status);
    const data = (await res.json()) as { contacts?: BrevoContact[] };
    const contacts = Array.isArray(data.contacts) ? data.contacts : [];
    all.push(...contacts);
    if (contacts.length < limit) return all;
    offset += contacts.length;
  }
  return all;
}

async function scanAll(): Promise<BrevoContact[]> {
  const all: BrevoContact[] = [];
  let offset = 0;
  const limit = 50;
  for (let page = 0; page < 40; page++) {
    const res = await brevoFetch(`/contacts?limit=${limit}&offset=${offset}&sort=desc`);
    if (!res.ok) throw new BrevoError(res.status);
    const data = (await res.json()) as { contacts?: BrevoContact[]; count?: number };
    const contacts = Array.isArray(data.contacts) ? data.contacts : [];
    all.push(...contacts);
    if (contacts.length < limit) break;
    offset += contacts.length;
    if (typeof data.count === 'number' && offset >= data.count) break;
  }
  return all;
}

async function scanForCode(code: string): Promise<BrevoContact | null> {
  const contacts = await scanAll();
  return (
    contacts.find(
      (contact) => normaliseReferralCode(stringOf(attr(contact.attributes, 'REFERRAL_CODE'))) === code,
    ) ?? null
  );
}

function stringOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value == null) return '';
  return String(value);
}

function missingCount(value: unknown): boolean {
  return value == null || (typeof value === 'string' && value.trim() === '');
}

function parseTime(value: unknown): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}
