#!/usr/bin/env node
/**
 * Audit dist HTML against the site-wide external-link rules.
 * Exit 1 when any shipped anchor is missing a new tab, rel, or UTM parameters.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'dist');
const siteHosts = new Set(['littleweekender.co.uk', 'www.littleweekender.co.uk']);
const shareHosts = new Set(['wa.me', 'www.wa.me']);
const failures = [];
const counts = { internal: 0, external: 0, share: 0, facebook: 0 };

const files = await htmlFiles(root);
for (const file of files) {
  const raw = await readFile(file, 'utf8');
  const html = raw.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');
  const relPath = path.relative(root, file);
  for (const match of html.matchAll(/<a\b([^>]*)>/gi)) {
    const attrs = match[1] ?? '';
    const href = decodeAttr(readAttr(attrs, 'href') ?? '');
    if (!href) continue;
    const kind = classify(href);
    if (kind === 'skip') continue;
    const target = (readAttr(attrs, 'target') ?? '').toLowerCase();
    const rel = decodeAttr(readAttr(attrs, 'rel') ?? '');
    if (kind === 'internal') {
      counts.internal += 1;
      if (target === '_blank') fail(relPath, href, 'internal link opens in a new tab');
      if (hasUtm(href, 'utm_source')) fail(relPath, href, 'internal link carries utm_source');
      continue;
    }
    if (isFacebook(href)) {
      counts.facebook += 1;
      fail(relPath, href, 'facebook link');
    }
    if (target !== '_blank') fail(relPath, href, 'missing target="_blank"');
    if (!hasToken(rel, 'noopener') || !hasToken(rel, 'noreferrer')) {
      fail(relPath, href, 'missing rel="noopener noreferrer"');
    }
    if (kind === 'share') {
      counts.share += 1;
      continue;
    }
    counts.external += 1;
    const url = safeUrl(href);
    if (!url) {
      fail(relPath, href, 'external link is not a valid URL');
      continue;
    }
    if (url.searchParams.get('utm_source') !== 'littleweekender') fail(relPath, href, 'missing utm_source=littleweekender');
    if (url.searchParams.get('utm_medium') !== 'website') fail(relPath, href, 'missing utm_medium=website');
    if (!url.searchParams.get('utm_campaign')) fail(relPath, href, 'missing utm_campaign');
  }
}

const summary = `External-link audit: ${files.length} HTML files, ${counts.internal} internal, ${counts.external} external, ${counts.share} share, ${counts.facebook} facebook, ${failures.length} failures.`;
if (failures.length === 0) {
  console.log(summary);
  process.exit(0);
}
console.error(summary);
for (const line of failures) console.error(line);
process.exit(1);

function fail(file, href, reason) {
  failures.push(`${file}: ${reason}\n  ${href}`);
}

function isFacebook(href) {
  const url = safeUrl(href);
  if (!url) return /facebook\.com|fb\.com/i.test(href);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  return host === 'facebook.com' || host === 'fb.com' || host.endsWith('.facebook.com') || host.endsWith('.fb.com');
}

function classify(href) {
  const value = href.trim();
  const lower = value.toLowerCase();
  if (!value || lower.startsWith('#') || /^(mailto:|tel:|javascript:|sms:|data:)/i.test(value)) return 'skip';
  if (!/^https?:\/\//i.test(value)) return 'internal';
  const url = safeUrl(value);
  if (!url) return 'external';
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (siteHosts.has(host)) return 'internal';
  if (shareHosts.has(host)) return 'share';
  return 'external';
}

function hasUtm(href, key) {
  const query = href.split('#')[0]?.split('?')[1] ?? '';
  return query.split('&').some((part) => decodeURIComponent(part.split('=')[0] ?? '').toLowerCase() === key);
}

function hasToken(rel, token) {
  return rel.split(/\s+/).includes(token);
}

function safeUrl(href) {
  try {
    return new URL(href);
  } catch {
    return null;
  }
}

function readAttr(attrs, name) {
  const re = new RegExp(String.raw`(?:^|\s)${name}\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))`, 'i');
  const match = attrs.match(re);
  if (!match) return null;
  return match[1] ?? match[2] ?? match[3] ?? '';
}

function decodeAttr(value) {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (entity, body) => {
    if (body === 'amp') return '&';
    if (body === 'lt') return '<';
    if (body === 'gt') return '>';
    if (body === 'quot') return '"';
    if (body === 'apos') return "'";
    const code = body.startsWith('#x') ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
  });
}

async function htmlFiles(dir) {
  const found = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await htmlFiles(full)));
    else if (entry.isFile() && entry.name.endsWith('.html')) found.push(full);
  }
  return found;
}
