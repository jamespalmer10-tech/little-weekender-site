/**
 * Every event in week data, daily additions, and retained events, must
 * already have a local WebP under public/event-images/. The build stops
 * when one is missing, so a blank card cannot be published. Remote
 * hotlinks are not accepted.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { AstroIntegration } from 'astro';

const LOCAL_IMAGE = /^\/event-images\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;

export function auditEventImages(root = process.cwd()): string[] {
  const weeksDir = path.join(root, 'src/data/weeks');
  const publicDir = path.join(root, 'public');
  const problems: string[] = [];
  let files: string[] = [];
  try {
    files = readdirSync(weeksDir).filter((name) => name.endsWith('.json'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [`Could not read week data: ${message}`];
  }

  for (const file of files) {
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(path.join(weeksDir, file), 'utf8'));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      problems.push(`${file}: could not parse week file (${message})`);
      continue;
    }
    const week = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
    for (const listName of ['events', 'also_this_week'] as const) {
      auditImageList(problems, publicDir, week[listName], `${file} ${listName}`);
    }
  }

  const dailyPath = path.join(root, 'src/data/daily-events.json');
  if (existsSync(dailyPath)) {
    let daily: unknown;
    try {
      daily = JSON.parse(readFileSync(dailyPath, 'utf8'));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      problems.push(`daily-events.json: could not parse (${message})`);
      return problems;
    }
    auditImageList(problems, publicDir, daily, 'daily-events.json');
  }

  const retainedPath = path.join(root, 'src/data/retained-events.json');
  if (existsSync(retainedPath)) {
    let retained: unknown;
    try {
      retained = JSON.parse(readFileSync(retainedPath, 'utf8'));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      problems.push(`retained-events.json: could not parse (${message})`);
      return problems;
    }
    auditImageList(problems, publicDir, retained, 'retained-events.json');
  }
  return problems;
}

function auditImageList(problems: string[], publicDir: string, list: unknown, labelPrefix: string): void {
  if (!Array.isArray(list)) return;
  list.forEach((item, index) => {
    const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim() : `${index}`;
    const label = `${labelPrefix}[${index}] (${name})`;
    const image = row.image && typeof row.image === 'object' ? (row.image as Record<string, unknown>) : null;
    if (!image) {
      problems.push(`${label} is missing a local image.`);
      return;
    }
    const src = typeof image.src === 'string' ? image.src.trim() : '';
    const alt = typeof image.alt === 'string' ? image.alt.trim() : '';
    const width = typeof image.width === 'number' ? image.width : 0;
    const height = typeof image.height === 'number' ? image.height : 0;
    const credit = typeof image.credit === 'string' ? image.credit.trim() : '';
    const author = typeof image.author === 'string' ? image.author.trim() : '';
    if (!LOCAL_IMAGE.test(src)) {
      problems.push(`${label} needs a local /event-images/*.webp path, not a remote image.`);
    } else if (!existsSync(path.join(publicDir, src.replace(/^\//, '')))) {
      problems.push(`${label} points at ${src}, but that file is not in public/.`);
    }
    if (!alt) problems.push(`${label} is missing alt text.`);
    if (!credit && !author) problems.push(`${label} is missing an image credit.`);
    if (!width || !height) problems.push(`${label} is missing image width and height.`);
    if (typeof image.url === 'string' && /^https?:/i.test(image.url)) {
      problems.push(`${label} still has a remote image url. Store the local path only.`);
    }
  });
}

export function eventImagesIntegration(): AstroIntegration {
  return {
    name: 'event-images',
    hooks: {
      'astro:config:setup': () => {
        const problems = auditEventImages();
        if (problems.length === 0) return;
        throw new Error(`Event images are required:\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
      },
    },
  };
}
