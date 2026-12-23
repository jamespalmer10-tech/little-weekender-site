import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { campaignFromPathname } from './externalLinks.ts';
import { eventJsonLdProblems, eventNodesFromHtml, londonCalendarDate } from './event-jsonld.ts';

/**
 * Every Event JSON-LD in the built HTML must have a name, dates, place,
 * and a GBP offer. A current event has EventScheduled and InStock or SoldOut.
 * An ended event omits eventStatus and does not claim InStock. A price, when
 * present, has to be a number.
 */
export function eventJsonLdIntegration(): AstroIntegration {
  return {
    name: 'event-json-ld',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const outDir = fileURLToPath(dir);
        const files = await htmlFiles(outDir);
        const problems: string[] = [];
        const today = londonCalendarDate();
        const seen = new Map<string, { price: boolean; endDate: boolean; validFrom: boolean; performer: boolean; inStock: boolean }>();
        let objects = 0;

        for (const file of files) {
          const html = await readFile(file, 'utf8');
          const relative = path.relative(outDir, file);
          const { nodes, errors } = eventNodesFromHtml(html);
          for (const error of errors) problems.push(`${relative}: ${error}`);
          const campaign = campaignFromHtmlFile(outDir, file);
          nodes.forEach((node, index) => {
            objects += 1;
            const record = node && typeof node === 'object' ? (node as Record<string, unknown>) : {};
            const name = typeof record.name === 'string' && record.name ? record.name : `event ${index + 1}`;
            const label = `${relative} “${name}”`;
            problems.push(...eventJsonLdProblems(node, label, campaign, today));
            const key = typeof record.url === 'string' && record.url ? record.url : `${relative}:${name}`;
            const offers = record.offers && typeof record.offers === 'object' ? (record.offers as Record<string, unknown>) : {};
            const current = seen.get(key) ?? { price: false, endDate: false, validFrom: false, performer: false, inStock: false };
            current.endDate = current.endDate || typeof record.endDate === 'string';
            current.price = current.price || typeof offers.price === 'number';
            current.validFrom = current.validFrom || typeof offers.validFrom === 'string';
            current.performer = current.performer || record.performer != null;
            current.inStock = current.inStock || offers.availability === 'https://schema.org/InStock';
            seen.set(key, current);
          });
        }

        const rows = [...seen.values()];
        const count = (key: 'price' | 'endDate' | 'validFrom' | 'performer' | 'inStock') => rows.filter((row) => row[key]).length;
        logger.info(
          `Event JSON-LD: ${objects} object${objects === 1 ? '' : 's'} for ${rows.length} event${rows.length === 1 ? '' : 's'}. ` +
            `price ${count('price')}, endDate ${count('endDate')}, validFrom ${count('validFrom')}, performer ${count('performer')}, inStock ${count('inStock')}.`,
        );
        if (problems.length === 0) return;
        throw new Error(`Event JSON-LD is incomplete:\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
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

function campaignFromHtmlFile(outDir: string, file: string): string {
  let relative = path.relative(outDir, file).split(path.sep).join('/');
  if (relative === 'index.html') return 'homepage';
  if (relative.endsWith('/index.html')) relative = relative.slice(0, -'/index.html'.length);
  else if (relative.endsWith('.html')) relative = relative.slice(0, -'.html'.length);
  return campaignFromPathname(`/${relative}`);
}
