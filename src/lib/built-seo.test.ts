import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dist = path.join(root, 'dist');

function htmlFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) found.push(...htmlFiles(full));
    else if (entry.endsWith('.html')) found.push(full);
  }
  return found;
}

function decode(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)));
}

function read(relative: string): string {
  return readFileSync(path.join(dist, relative), 'utf8');
}

function jsonLd(html: string): unknown[] {
  const nodes: unknown[] = [];
  for (const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    nodes.push(JSON.parse(match[1] ?? ''));
  }
  return nodes;
}

function typesIn(value: unknown, found: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) typesIn(item, found);
    return;
  }
  if (!value || typeof value !== 'object') return;
  const record = value as Record<string, unknown>;
  const kind = record['@type'];
  for (const type of Array.isArray(kind) ? kind : [kind]) {
    if (typeof type === 'string') found.add(type);
  }
  if (record['@graph']) typesIn(record['@graph'], found);
}

test('every built page title is 60 characters or fewer', () => {
  assert.ok(existsSync(dist), 'dist/ is missing. Run npm run build before this test.');
  const files = htmlFiles(dist);
  assert.ok(files.length > 0, 'dist/ has no HTML pages');
  const over: string[] = [];
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    const match = html.match(/<title>([^<]*)<\/title>/i);
    assert.ok(match, `${path.relative(dist, file)} has no title`);
    const title = decode(match[1] ?? '');
    if (title.length > 60) over.push(`${title.length} ${path.relative(dist, file)}: ${title}`);
  }
  assert.deepEqual(over, []);
});

test('built archive issue pages have exactly one h1', () => {
  assert.ok(existsSync(dist), 'dist/ is missing. Run npm run build before this test.');
  const archive = path.join(dist, 'archive');
  const pages = htmlFiles(archive).filter((file) => path.relative(archive, file) !== 'index.html');
  assert.ok(pages.length > 0);
  for (const file of pages) {
    const html = readFileSync(file, 'utf8');
    const count = html.match(/<h1\b/gi)?.length ?? 0;
    assert.equal(count, 1, path.relative(dist, file));
  }
});

test('built JSON-LD parses, and event, guide and archive pages carry the new nodes', () => {
  assert.ok(existsSync(dist), 'dist/ is missing. Run npm run build before this test.');
  const files = htmlFiles(dist);
  let scripts = 0;
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
    for (const block of blocks) {
      scripts += 1;
      JSON.parse(block[1] ?? '');
    }
  }
  assert.ok(scripts > 0);

  const homeTypes = new Set<string>();
  typesIn(jsonLd(read('index.html')), homeTypes);
  assert.ok(homeTypes.has('Organization'));
  assert.ok(homeTypes.has('WebSite'));

  const eventHtml = read('events/eaton-park-tunnel-of-lights/index.html');
  const eventTypes = new Set<string>();
  const eventNodes = jsonLd(eventHtml);
  typesIn(eventNodes, eventTypes);
  assert.ok(eventTypes.has('Event'));
  assert.ok(eventTypes.has('BreadcrumbList'));
  assert.ok(eventTypes.has('Organization'));
  assert.ok(eventTypes.has('WebSite'));
  const event = findType(eventNodes, 'Event');
  assert.equal(event?.eventStatus, 'https://schema.org/EventScheduled');
  const address = (event?.location as { address?: { '@type'?: string; addressLocality?: string } } | undefined)?.address;
  assert.equal(address?.['@type'], 'PostalAddress');
  assert.equal(address?.addressLocality, 'Norwich');
  assert.equal((event?.organizer as { '@type'?: string; name?: string } | undefined)?.['@type'], 'Organization');
  assert.equal((event?.organizer as { name?: string } | undefined)?.name, 'Eaton Park Miniature Railway');
  const description = eventHtml.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
  const decoded = decode(description);
  assert.ok(decoded.length <= 155, decoded);
  assert.match(decoded, /Sun 13 Dec/);
  assert.match(decoded, /Eaton Park/);
  assert.match(decoded, /£/);
  assert.match(eventHtml, /Chris Eve<\/a>|Chris Eve<\/p>|Chris Eve</);
  const creditAt = eventHtml.indexOf('Chris Eve');
  const badgesAt = eventHtml.indexOf('class="badges"');
  assert.ok(creditAt > 0 && badgesAt > creditAt);
  assert.match(eventHtml.slice(creditAt, badgesAt), /<\/p>/);

  const guideTypes = new Set<string>();
  typesIn(jsonLd(read('guides/days-out-in-holkham-with-kids/index.html')), guideTypes);
  assert.ok(guideTypes.has('BreadcrumbList'));
  assert.equal(decode(read('guides/days-out-in-holkham-with-kids/index.html').match(/<title>([^<]*)<\/title>/)?.[1] ?? ''), 'Days out in Holkham with kids · Little Weekender');

  const archiveFiles = htmlFiles(path.join(dist, 'archive')).filter((file) => path.relative(path.join(dist, 'archive'), file) !== 'index.html');
  const archiveHtml = readFileSync(archiveFiles[0] ?? '', 'utf8');
  const archiveTypes = new Set<string>();
  typesIn(jsonLd(archiveHtml), archiveTypes);
  assert.ok(archiveTypes.has('BreadcrumbList'));

  const canonicals = [...eventHtml.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(canonicals.every((href) => href?.endsWith('/')));

  const sitemap = readFileSync(path.join(dist, 'sitemap-0.xml'), 'utf8');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1] ?? '');
  assert.ok(locs.length > 0);
  assert.ok(locs.every((loc) => loc.endsWith('/')));
  assert.ok(existsSync(path.join(dist, 'favicon.ico')));
});

function findType(nodes: unknown[], type: string): Record<string, unknown> | undefined {
  const found: Record<string, unknown>[] = [];
  const walk = (value: unknown) => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (!value || typeof value !== 'object') return;
    const record = value as Record<string, unknown>;
    const kind = record['@type'];
    const types = Array.isArray(kind) ? kind : [kind];
    if (types.includes(type)) found.push(record);
    if (record['@graph']) walk(record['@graph']);
  };
  walk(nodes);
  return found[0];
}
