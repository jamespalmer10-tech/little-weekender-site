/**
 * External http(s) links open in a new tab and carry UTM parameters.
 * Same-site links, mailto, tel, javascript, and hash anchors are left alone.
 * wa.me share links open in a new tab and do not get UTMs.
 */

import { withTrailingSlash } from './trailing-slash.ts';

export const UTM_SOURCE = 'littleweekender';
export const UTM_MEDIUM = 'website';

const SITE_HOSTS = new Set(['littleweekender.co.uk', 'www.littleweekender.co.uk']);
const SHARE_HOSTS = new Set(['wa.me', 'www.wa.me']);
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'] as const;

export type LinkKind = 'skip' | 'internal' | 'share' | 'external';

export type AnchorAttrs = {
  href: string;
  target?: '_blank';
  rel?: string;
};

type HastNode = {
  type: string;
  tagName?: string;
  name?: string | null;
  value?: string;
  properties?: Record<string, unknown>;
  attributes?: MdxAttribute[];
  children?: HastNode[];
};

type MdxAttribute = {
  type: string;
  name: string;
  value?: string | null | { type?: string; value?: string };
};

export function campaignFromPathname(pathname: string): string {
  const path = normalizePathname(pathname);
  if (path === '/') return 'homepage';
  const parts = path.split('/').filter(Boolean);
  const head = parts[0] ?? '';
  if (head === 'events' || head === 'archive') return head;
  if (head === 'guides' && parts.length >= 2) return slugify(parts.slice(1).join('-'));
  if (head === 'areas') return parts[1] ? `area-${slugify(parts[1])}` : 'areas';
  return slugify(parts.join('-'));
}

export function campaignFromMarkdownFile(filePath: string | undefined): string {
  const fsPath = toFilesystemPath(filePath);
  if (!fsPath) return 'page';
  const normalized = fsPath.replace(/\\/g, '/');
  const marker = '/src/pages/';
  const pagesAt = normalized.lastIndexOf(marker);
  if (pagesAt >= 0) {
    let route = normalized.slice(pagesAt + marker.length);
    route = route.replace(/\.(md|mdx|markdown)$/i, '');
    if (route === 'index') return 'homepage';
    if (route.endsWith('/index')) route = route.slice(0, -'/index'.length);
    return campaignFromPathname(`/${route}`);
  }
  const base = normalized.split('/').pop() ?? '';
  const slug = base.replace(/\.(md|mdx|markdown)$/i, '');
  if (!slug || slug.toLowerCase() === 'index') return 'page';
  return slugify(slug);
}

export function classifyHref(href: string): LinkKind {
  const trimmed = href.trim();
  if (!trimmed) return 'skip';
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('#') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('tel:') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('sms:') ||
    lower.startsWith('data:')
  ) {
    return 'skip';
  }
  if (!/^https?:\/\//i.test(trimmed)) return 'internal';
  let hostname: string;
  try {
    hostname = new URL(trimmed).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return 'external';
  }
  if (SITE_HOSTS.has(hostname)) return 'internal';
  if (SHARE_HOSTS.has(hostname)) return 'share';
  return 'external';
}

/** Append missing UTM parameters. Existing query strings and hashes stay as they are. */
export function withUtm(href: string, campaign: string): string {
  const { path, query, hash } = splitHref(href);
  const keys = queryKeys(query);
  const extra: string[] = [];
  if (!keys.has('utm_source')) extra.push(`utm_source=${encodeURIComponent(UTM_SOURCE)}`);
  if (!keys.has('utm_medium')) extra.push(`utm_medium=${encodeURIComponent(UTM_MEDIUM)}`);
  const slug = campaign.trim();
  if (!keys.has('utm_campaign') && slug) extra.push(`utm_campaign=${encodeURIComponent(slug)}`);
  if (extra.length === 0) return href;
  const nextQuery = query ? `${query}&${extra.join('&')}` : extra.join('&');
  return `${path}?${nextQuery}${hash}`;
}

export function externalAnchor(href: string, campaign: string, extraRel?: string): AnchorAttrs {
  const kind = classifyHref(href);
  if (kind === 'skip' || kind === 'internal') {
    return { href: kind === 'internal' ? withTrailingSlash(withoutTrackedUtm(href)) : href };
  }
  const rel = joinRel(extraRel, 'noopener', 'noreferrer');
  if (kind === 'share') {
    return { href: withoutTrackedUtm(href), target: '_blank', rel };
  }
  return { href: withUtm(href, campaign), target: '_blank', rel };
}

/** Rewrite `<a>` tags in an HTML document. Skips comments, scripts, and styles. */
export function rewriteExternalAnchors(html: string, campaign: string): string {
  const blockRe = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi;
  let result = '';
  let last = 0;
  for (const match of html.matchAll(blockRe)) {
    const index = match.index ?? 0;
    result += rewriteAnchorTags(html.slice(last, index), campaign);
    result += match[0];
    last = index + match[0].length;
  }
  result += rewriteAnchorTags(html.slice(last), campaign);
  return result;
}

/** Apply the same rules to a rehype/hast tree, including raw HTML and MDX `<a>` elements. */
export function transformLinkTree(tree: HastNode, campaign: string): void {
  walk(tree, (node) => {
    if ((node.type === 'raw' || node.type === 'html') && typeof node.value === 'string') {
      node.value = rewriteExternalAnchors(node.value, campaign);
      return;
    }
    if (node.type === 'element' && node.tagName === 'a') {
      applyHastAnchor(node, campaign);
      return;
    }
    if ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && node.name === 'a') {
      applyMdxAnchor(node, campaign);
    }
  });
}

function walk(node: HastNode, visit: (node: HastNode) => void): void {
  visit(node);
  if (!node.children) return;
  for (const child of node.children) walk(child, visit);
}

function applyHastAnchor(node: HastNode, campaign: string): void {
  const properties = node.properties ?? (node.properties = {});
  const current = propertyText(properties.href);
  if (!current) return;
  const kind = classifyHref(current);
  if (kind === 'skip') return;
  const link = externalAnchor(current, campaign, propertyText(properties.rel));
  if (link.href !== current) properties.href = link.href;
  if (kind === 'internal') {
    if (propertyText(properties.target).toLowerCase() === '_blank') delete properties.target;
    return;
  }
  if (link.target) properties.target = link.target;
  if (link.rel) properties.rel = link.rel.split(' ');
}

function applyMdxAnchor(node: HastNode, campaign: string): void {
  const attributes = node.attributes ?? (node.attributes = []);
  const hrefAttr = attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === 'href');
  if (!hrefAttr || typeof hrefAttr.value !== 'string') return;
  const kind = classifyHref(hrefAttr.value);
  if (kind === 'skip') return;
  const relAttr = attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === 'rel');
  const extraRel = relAttr && typeof relAttr.value === 'string' ? relAttr.value : undefined;
  const link = externalAnchor(hrefAttr.value, campaign, extraRel);
  if (link.href !== hrefAttr.value) hrefAttr.value = link.href;
  if (kind === 'internal') {
    const target = attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === 'target');
    if (target && typeof target.value === 'string' && target.value.toLowerCase() === '_blank') {
      removeMdxAttribute(attributes, 'target');
    }
    return;
  }
  if (link.target) upsertMdxAttribute(attributes, 'target', link.target);
  if (link.rel) upsertMdxAttribute(attributes, 'rel', link.rel);
}

function upsertMdxAttribute(attributes: MdxAttribute[], name: string, value: string): void {
  const existing = attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === name);
  if (existing) {
    existing.value = value;
    return;
  }
  attributes.push({ type: 'mdxJsxAttribute', name, value });
}

function removeMdxAttribute(attributes: MdxAttribute[], name: string): void {
  const index = attributes.findIndex((attr) => attr.type === 'mdxJsxAttribute' && attr.name === name);
  if (index >= 0) attributes.splice(index, 1);
}

function propertyText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.filter((item) => typeof item === 'string').join(' ');
  return '';
}

function rewriteAnchorTags(html: string, campaign: string): string {
  const anchorRe = /<a\b([^>]*)>/gi;
  return html.replace(anchorRe, (full, attrs: string) => rewriteOneAnchor(full, attrs, campaign));
}

function rewriteOneAnchor(full: string, attrs: string, campaign: string): string {
  const rawHref = readAttr(attrs, 'href');
  if (rawHref == null) return full;
  const href = decodeHtmlAttr(rawHref);
  const kind = classifyHref(href);
  if (kind === 'skip') return full;

  if (kind === 'internal') {
    const cleaned = withTrailingSlash(withoutTrackedUtm(href));
    const blank = (readAttr(attrs, 'target') ?? '').toLowerCase() === '_blank';
    if (cleaned === href && !blank) return full;
    let next = attrs;
    if (cleaned !== href) next = upsertAttr(next, 'href', cleaned);
    if (blank) next = removeAttr(next, 'target');
    return `<a${next}>`;
  }

  const existingRel = decodeHtmlAttr(readAttr(attrs, 'rel') ?? '');
  const link = externalAnchor(href, campaign, existingRel);
  const targetOk = (readAttr(attrs, 'target') ?? '') === '_blank';
  const relOk = hasToken(existingRel, 'noopener') && hasToken(existingRel, 'noreferrer');
  if (href === link.href && targetOk && relOk) return full;

  let next = attrs;
  if (href !== link.href) next = upsertAttr(next, 'href', link.href);
  if (!targetOk && link.target) next = upsertAttr(next, 'target', link.target);
  if (!relOk && link.rel) next = upsertAttr(next, 'rel', link.rel);
  return `<a${next}>`;
}

function withoutTrackedUtm(href: string): string {
  const { path, query, hash } = splitHref(href);
  if (!query) return href;
  const kept = query.split('&').filter((part) => {
    if (!part) return false;
    const key = decodeKey(part.split('=')[0] ?? '');
    return !UTM_KEYS.includes(key as (typeof UTM_KEYS)[number]);
  });
  if (kept.length === query.split('&').filter(Boolean).length) return href;
  if (kept.length === 0) return `${path}${hash}`;
  return `${path}?${kept.join('&')}${hash}`;
}

function splitHref(href: string): { path: string; query: string; hash: string } {
  const hashAt = href.indexOf('#');
  const hash = hashAt >= 0 ? href.slice(hashAt) : '';
  const beforeHash = hashAt >= 0 ? href.slice(0, hashAt) : href;
  const queryAt = beforeHash.indexOf('?');
  if (queryAt < 0) return { path: beforeHash, query: '', hash };
  return {
    path: beforeHash.slice(0, queryAt),
    query: beforeHash.slice(queryAt + 1),
    hash,
  };
}

function queryKeys(query: string): Set<string> {
  const keys = new Set<string>();
  if (!query) return keys;
  for (const part of query.split('&')) {
    if (!part) continue;
    keys.add(decodeKey(part.split('=')[0] ?? ''));
  }
  return keys;
}

function decodeKey(raw: string): string {
  const plus = raw.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(plus);
  } catch {
    return plus;
  }
}

function joinRel(...parts: Array<string | undefined>): string {
  const tokens: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (!part) continue;
    for (const token of part.split(/\s+/)) {
      if (!token || seen.has(token)) continue;
      seen.add(token);
      tokens.push(token);
    }
  }
  return tokens.join(' ');
}

function hasToken(rel: string, token: string): boolean {
  return rel.split(/\s+/).includes(token);
}

function normalizePathname(pathname: string): string {
  let path = pathname.split('?')[0]?.split('#')[0] ?? '/';
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep the raw path when it is not valid encoding.
  }
  path = path.replace(/\/index\.html$/i, '').replace(/\.html$/i, '');
  if (path.length > 1) path = path.replace(/\/+$/, '');
  if (!path.startsWith('/')) path = `/${path}`;
  return path || '/';
}

function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'page';
}

function toFilesystemPath(filePath: string | undefined): string {
  if (!filePath) return '';
  if (filePath.startsWith('file:')) {
    try {
      return decodeURIComponent(new URL(filePath).pathname);
    } catch {
      return filePath;
    }
  }
  return filePath;
}

function readAttr(attrs: string, name: string): string | null {
  const re = new RegExp(String.raw`(?:^|\s)${name}\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))`, 'i');
  const match = attrs.match(re);
  if (!match) return null;
  return match[1] ?? match[2] ?? match[3] ?? '';
}

function upsertAttr(attrs: string, name: string, value: string): string {
  const re = new RegExp(String.raw`(^|\s)${name}\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>]+)`, 'i');
  const rendered = `${name}="${escapeAttr(value)}"`;
  if (re.test(attrs)) return attrs.replace(re, `$1${rendered}`);
  const pad = attrs.length === 0 || /\s$/.test(attrs) ? '' : ' ';
  return `${attrs}${pad}${rendered}`;
}

function removeAttr(attrs: string, name: string): string {
  const re = new RegExp(String.raw`(^|\s)${name}\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>]+)`, 'i');
  return attrs.replace(re, '');
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function decodeHtmlAttr(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos|nbsp);/g, (entity, body: string) => {
    switch (body) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      case 'nbsp':
        return '\u00a0';
      default: {
        const codePoint = body.startsWith('#x')
          ? Number.parseInt(body.slice(2), 16)
          : body.startsWith('#')
            ? Number.parseInt(body.slice(1), 10)
            : Number.NaN;
        if (!Number.isFinite(codePoint)) return entity;
        try {
          return String.fromCodePoint(codePoint);
        } catch {
          return entity;
        }
      }
    }
  });
}
