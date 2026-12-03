/**
 * Build-time cache for remote event photos.
 *
 * Week JSON still stores the Wikimedia URL. At render we download it with a
 * descriptive User-Agent, resize to a 640px-wide WebP, and serve that file
 * from this site. A failed or offline download drops the photo (the card
 * keeps its emoji) instead of hotlinking the third party.
 */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import sharp from 'sharp';

const TARGET_WIDTH = 640;
const QUALITY = 75;
const VERSION = 1;
const MAX_BYTES = 25 * 1024 * 1024;
const USER_AGENT = 'LittleWeekender/1.0 (https://littleweekender.co.uk; static site build)';

const CACHE_DIR = path.join(process.cwd(), '.cache', 'event-images');

export interface EventPhoto {
  src: string;
  width: number;
  height: number;
}

const pending = new Map<string, Promise<EventPhoto | null>>();
let downloadQueue: Promise<unknown> = Promise.resolve();

export function eventImagesIntegration(): AstroIntegration {
  return {
    name: 'event-images',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use((req, res, next) => {
          const pathname = req.url?.split('?')[0] ?? '';
          const name = cachedName(pathname);
          if (!name) {
            next();
            return;
          }
          const file = path.join(CACHE_DIR, name);
          if (!existsSync(file)) {
            next();
            return;
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', 'image/webp');
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          createReadStream(file).pipe(res);
        });
      },
      'astro:build:done': async ({ dir, logger }) => {
        const outDir = fileURLToPath(dir);
        const names = await referencedImages(outDir);
        await mkdir(path.join(outDir, 'event-images'), { recursive: true });
        let copied = 0;
        for (const name of names) {
          const from = path.join(CACHE_DIR, name);
          if (!existsSync(from)) {
            logger.warn(`Event image ${name} is referenced but missing from the cache.`);
            continue;
          }
          await writeFile(path.join(outDir, 'event-images', name), await readFile(from));
          copied += 1;
        }
        logger.info(`Published ${copied} first-party event image${copied === 1 ? '' : 's'}.`);
      },
    },
  };
}

/** Local WebP for a remote photo, or null when it cannot be fetched. */
export function resolveEventImage(url: string | null | undefined): Promise<EventPhoto | null> {
  const raw = typeof url === 'string' ? url.trim() : '';
  if (!raw) return Promise.resolve(null);
  const existing = pending.get(raw);
  if (existing) return existing;
  const job = localize(raw);
  pending.set(raw, job);
  return job;
}

async function localize(url: string): Promise<EventPhoto | null> {
  const id = cacheId(url);
  const imageFile = `${id}.webp`;
  const metaFile = `${id}.json`;
  try {
    const cached = await readCache(imageFile, metaFile);
    if (cached) return cached;
    const bytes = await enqueue(() => downloadImage(url));
    if (!bytes) return null;
    const rendered = await sharp(bytes, { failOn: 'none' })
      .rotate()
      .resize({ width: TARGET_WIDTH, withoutEnlargement: true })
      .webp({ quality: QUALITY, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    const width = rendered.info.width ?? 0;
    const height = rendered.info.height ?? 0;
    if (!width || !height) return null;
    await mkdir(CACHE_DIR, { recursive: true });
    await writeAtomic(path.join(CACHE_DIR, imageFile), rendered.data);
    await writeAtomic(path.join(CACHE_DIR, metaFile), Buffer.from(JSON.stringify({ width, height })));
    return { src: `/event-images/${imageFile}`, width, height };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[event-image] skipped ${url}: ${message}`);
    return null;
  }
}

async function readCache(imageFile: string, metaFile: string): Promise<EventPhoto | null> {
  const imagePath = path.join(CACHE_DIR, imageFile);
  const metaPath = path.join(CACHE_DIR, metaFile);
  if (!existsSync(imagePath) || !existsSync(metaPath)) return null;
  try {
    const meta = JSON.parse(await readFile(metaPath, 'utf8')) as { width?: unknown; height?: unknown };
    const width = typeof meta.width === 'number' ? meta.width : 0;
    const height = typeof meta.height === 'number' ? meta.height : 0;
    if (!width || !height) return null;
    return { src: `/event-images/${imageFile}`, width, height };
  } catch {
    return null;
  }
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = downloadQueue.then(task, task);
  downloadQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function downloadImage(pageUrl: string): Promise<Buffer | null> {
  const candidates = candidateUrls(pageUrl);
  if (candidates.length === 0) return null;
  let lastError = 'no response';
  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate, {
        headers: {
          'User-Agent': USER_AGENT,
          'Api-User-Agent': USER_AGENT,
          Accept: 'image/avif,image/webp,image/jpeg,image/png,image/*;q=0.8,*/*;q=0.5',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) {
        lastError = `${response.status} for ${candidate}`;
        continue;
      }
      const type = response.headers.get('content-type') ?? '';
      if (type && !type.startsWith('image/')) {
        lastError = `${type || 'unknown type'} for ${candidate}`;
        continue;
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length < 32 || bytes.length > MAX_BYTES) {
        lastError = `${bytes.length} bytes for ${candidate}`;
        continue;
      }
      await delay(120);
      return bytes;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
  }
  console.warn(`[event-image] download failed for ${pageUrl}: ${lastError}`);
  return null;
}

function candidateUrls(raw: string): string[] {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return [];
  }
  if (url.protocol !== 'https:') return [];
  const wider = widenWikimedia(url);
  return [...new Set(wider ? [wider, url.href] : [url.href])];
}

/** Ask Wikimedia for a ~960px thumbnail so a 250px preview is not upscaled. */
function widenWikimedia(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (host !== 'upload.wikimedia.org' && host !== 'thumb.wikimedia.org') return null;
  const parts = url.pathname.split('/');
  const thumbAt = parts.indexOf('thumb');
  if (thumbAt >= 0 && parts.length >= thumbAt + 5) {
    const file = parts[thumbAt + 3] ?? '';
    const sized = (parts[parts.length - 1] ?? '').match(/^(\d+)px-(.+)$/);
    if (!file || !sized || sized[2] !== file || Number(sized[1]) >= 960) return null;
    const next = new URL(url.href);
    next.hostname = 'upload.wikimedia.org';
    parts[parts.length - 1] = `960px-${file}`;
    next.pathname = parts.join('/');
    return next.href;
  }
  if (parts[1] === 'wikipedia' && parts[2] === 'commons' && parts.length === 6) {
    const file = parts[5] ?? '';
    const hashA = parts[3] ?? '';
    const hashB = parts[4] ?? '';
    if (!file || !hashA || !hashB) return null;
    return `https://upload.wikimedia.org/wikipedia/commons/thumb/${hashA}/${hashB}/${file}/960px-${file}`;
  }
  return null;
}

function cacheId(url: string): string {
  return createHash('sha256').update(`v${VERSION}|w${TARGET_WIDTH}|q${QUALITY}|${url}`).digest('hex').slice(0, 16);
}

function cachedName(pathname: string): string | null {
  const match = pathname.match(/^\/event-images\/([a-f0-9]{16}\.webp)$/);
  return match?.[1] ?? null;
}

async function referencedImages(outDir: string): Promise<Set<string>> {
  const names = new Set<string>();
  for (const file of await htmlFiles(outDir)) {
    const html = await readFile(file, 'utf8');
    for (const match of html.matchAll(/\/event-images\/([a-f0-9]{16}\.webp)/g)) {
      if (match[1]) names.add(match[1]);
    }
  }
  return names;
}

async function htmlFiles(dir: string): Promise<string[]> {
  const found: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await htmlFiles(full)));
    else if (entry.isFile() && entry.name.endsWith('.html')) found.push(full);
  }
  return found;
}

async function writeAtomic(file: string, data: Buffer): Promise<void> {
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, data);
  await rename(temp, file);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
