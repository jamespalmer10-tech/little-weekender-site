/**
 * Page URLs use a trailing slash, matching Astro `trailingSlash: 'always'`.
 * Files (a dot in the last segment) stay as they are. Netlify pretty URLs
 * already serve both forms, and a slash redirect there loops, so this module
 * only normalises the URLs we emit.
 */

const SITE_HOSTS = new Set(['littleweekender.co.uk', 'www.littleweekender.co.uk']);

export function withTrailingSlash(href: string): string {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#') || /^(mailto:|tel:|javascript:|sms:|data:)/i.test(trimmed)) return href;

  let origin = '';
  let source = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return href;
    }
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (!SITE_HOSTS.has(host)) return href;
    origin = url.origin;
    source = `${url.pathname}${url.search}${url.hash}`;
  }

  const hashAt = source.indexOf('#');
  const hash = hashAt >= 0 ? source.slice(hashAt) : '';
  const beforeHash = hashAt >= 0 ? source.slice(0, hashAt) : source;
  const queryAt = beforeHash.indexOf('?');
  const path = queryAt >= 0 ? beforeHash.slice(0, queryAt) : beforeHash;
  const query = queryAt >= 0 ? beforeHash.slice(queryAt) : '';
  if (!path.startsWith('/')) return href;

  const leaf = path.split('/').filter(Boolean).pop() ?? '';
  const slashed = leaf.includes('.') || path === '/' || path.endsWith('/') ? path : `${path}/`;
  const next = `${slashed}${query}${hash}`;
  return origin ? `${origin}${next}` : next;
}

/** Canonical page URL, without a query or hash, with a trailing slash on pages. */
export function canonicalUrl(pathname: string, site: string | URL): string {
  const origin = typeof site === 'string' ? new URL(site).origin : site.origin;
  const url = new URL(pathname || '/', origin);
  url.search = '';
  url.hash = '';
  const leaf = url.pathname.split('/').filter(Boolean).pop() ?? '';
  if (!leaf.includes('.') && url.pathname !== '/' && !url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
}
