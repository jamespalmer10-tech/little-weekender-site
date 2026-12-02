import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { campaignFromPathname, rewriteExternalAnchors } from './externalLinks';

/**
 * Last pass over the built HTML. Middleware already rewrites pages in dev and
 * during the build; this catches anything that still reaches dist/ as a plain
 * external <a>.
 */
export function externalLinksIntegration(): AstroIntegration {
  return {
    name: 'external-links',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const outDir = fileURLToPath(dir);
        const files = await htmlFiles(outDir);
        let rewritten = 0;
        for (const file of files) {
          const html = await readFile(file, 'utf8');
          const next = rewriteExternalAnchors(html, campaignFromDistFile(outDir, file));
          if (next === html) continue;
          await writeFile(file, next);
          rewritten += 1;
        }
        logger.info(`Checked ${files.length} HTML files, updated ${rewritten}.`);
      },
    },
  };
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

function campaignFromDistFile(outDir: string, file: string): string {
  let rel = path.relative(outDir, file).split(path.sep).join('/');
  if (rel === 'index.html') return 'homepage';
  if (rel.endsWith('/index.html')) rel = rel.slice(0, -'/index.html'.length);
  else if (rel.endsWith('.html')) rel = rel.slice(0, -'.html'.length);
  return campaignFromPathname(`/${rel}`);
}
