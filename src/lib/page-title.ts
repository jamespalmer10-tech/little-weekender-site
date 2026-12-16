/**
 * Document titles stay within 60 characters. The brand suffix is kept when
 * the page name, or a cleaner cut of it, still fits. Otherwise the full
 * page name is used when that itself fits, and a word-boundary cut when it
 * does not.
 */
export const TITLE_SUFFIX = ' · Little Weekender';
export const MAX_TITLE_LENGTH = 60;

const DANGLING = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);

const FILLERS = [
  /^family days out in /i,
  /^family days out on the /i,
  /^family days out on /i,
  /^family days out /i,
  /^things to do /i,
  /^family /i,
];

export function buildPageTitle(input: string, max = MAX_TITLE_LENGTH): string {
  const clean = input.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;

  const suffixed = clean.endsWith(TITLE_SUFFIX);
  const name = (suffixed ? clean.slice(0, -TITLE_SUFFIX.length) : clean).trim();
  const budget = suffixed ? max - TITLE_SUFFIX.length : max;

  if (suffixed && budget >= 12) {
    const shortened = longestCleanCut(name, budget);
    if (shortened) return shortened + TITLE_SUFFIX;
  }

  if (name.length <= max && name.length > 0) return name;

  if (suffixed && budget >= 12) {
    const clipped = clipWords(subtitleHead(name), budget);
    if (clipped.length >= 20 && clipped.length <= budget && !edgeWord(clipped, 'end')) {
      return clipped + TITLE_SUFFIX;
    }
  }
  return clipWords(name || clean, max);
}

function subtitleHead(name: string): string {
  const noParen = name.replace(/\s*\([^)]*\)\s*$/, '').trim() || name;
  const head = noParen.split(/\s*(?::|\+(?=\s)|[\u2013\u2014])\s+/)[0]?.trim() ?? '';
  return head.length >= 12 ? head : noParen;
}

function longestCleanCut(name: string, budget: number): string {
  const bases = new Set<string>([name]);
  const noParen = name.replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (noParen) bases.add(noParen);
  for (const base of [...bases]) {
    const head = base.split(/\s*(?::|\+(?=\s)|[\u2013\u2014])\s+/)[0]?.trim() ?? '';
    if (head.length >= 12) bases.add(head);
  }

  const extras = naturalCuts(name);
  let best = '';
  for (const base of bases) {
    for (const candidate of [base, ...fillerCuts(base), ...extras]) {
      const value = candidate.trim();
      if (!value || value.length > budget || value.length <= best.length) continue;
      if (edgeWord(value, 'end') || edgeWord(value, 'start')) continue;
      // "in Great Yarmouth and on the east coast" loses its "in" and leaves "and on".
      if (/\band on\b/i.test(value)) continue;
      best = value;
    }
  }
  return best;
}

/** "Family days out in X and on the Y" becomes "X & the Y with kids". */
function naturalCuts(name: string): string[] {
  const match = name.match(/^family days out in (.+?) and on the (.+)$/i);
  const place = match?.[1]?.trim() ?? '';
  const rest = match?.[2]?.trim() ?? '';
  if (!place || !rest) return [];
  return [`${place} & the ${rest} with kids`];
}

function fillerCuts(value: string): string[] {
  const cuts: string[] = [];
  for (const filler of FILLERS) {
    if (!filler.test(value)) continue;
    const next = value.replace(filler, '').trim();
    if (!next) continue;
    cuts.push(next.charAt(0).toUpperCase() + next.slice(1));
  }
  return cuts;
}

function edgeWord(value: string, edge: 'start' | 'end'): boolean {
  const words = value.split(/\s+/);
  const word = edge === 'start' ? words[0] : words[words.length - 1];
  const bare = (word ?? '').toLowerCase().replace(/[^a-z]/g, '');
  return DANGLING.has(bare);
}

function clipWords(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.lastIndexOf(' ', max);
  let slice = cut >= 12 ? text.slice(0, cut) : text.slice(0, max);
  let words = slice.trim().split(/\s+/);
  while (words.length > 1 && edgeWord(words[words.length - 1] ?? '', 'end')) words.pop();
  const result = words.join(' ').replace(/[\s:,+\u2013\u2014-]+$/g, '').trim();
  if (result.length > 0 && result.length <= max) return result;
  return text.slice(0, max).trim();
}
