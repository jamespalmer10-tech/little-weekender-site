/**
 * Site-wide schema.org nodes. Organization and WebSite are on every page.
 * BreadcrumbList is added for guides, areas, events and archive when the
 * page has not already supplied one. Visible breadcrumbs stay on the pages
 * that already render them.
 */

const SECTIONS: Record<string, { name: string; href: string } | null> = {
  areas: { name: 'Areas', href: '/areas/' },
  events: { name: 'Events', href: '/events/' },
  archive: { name: 'Past issues', href: '/archive/' },
  guides: { name: 'Guides', href: '/guides/' },
};

export function containsJsonLdType(value: unknown, type: string): boolean {
  if (Array.isArray(value)) return value.some((item) => containsJsonLdType(item, type));
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  const kind = record['@type'];
  const types = Array.isArray(kind) ? kind : [kind];
  if (types.includes(type)) return true;
  if ('@graph' in record) return containsJsonLdType(record['@graph'], type);
  return false;
}

export function siteGraph(origin: string, breadcrumb?: Record<string, unknown> | null): Record<string, unknown> {
  const site = origin.replace(/\/$/, '');
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Organization',
      '@id': `${site}/#organization`,
      name: 'Little Weekender',
      url: `${site}/`,
      description: 'Family events in Norfolk for children aged 0–10. One email a week.',
      logo: {
        '@type': 'ImageObject',
        url: `${site}/apple-touch-icon.png`,
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${site}/#website`,
      name: 'Little Weekender',
      url: `${site}/`,
      inLanguage: 'en-GB',
      publisher: { '@id': `${site}/#organization` },
    },
  ];
  if (breadcrumb) graph.push(breadcrumb);
  return { '@context': 'https://schema.org', '@graph': graph };
}

export function breadcrumbList(pathname: string, label: string, origin: string): Record<string, unknown> | null {
  const site = origin.replace(/\/$/, '');
  const path = pagePath(pathname);
  const parts = path.split('/').filter(Boolean);
  const sectionKey = parts[0] ?? '';
  if (!Object.prototype.hasOwnProperty.call(SECTIONS, sectionKey)) return null;

  const currentName = label.trim() || sectionName(sectionKey);
  const elements = [crumb(1, 'Home', `${site}/`)];
  const section = SECTIONS[sectionKey];
  if (parts.length === 1) {
    elements.push(crumb(2, currentName || section?.name || sectionKey, `${site}${path}`));
  } else if (section) {
    elements.push(crumb(2, section.name, `${site}${section.href}`));
    elements.push(crumb(3, currentName, `${site}${path}`));
  } else {
    elements.push(crumb(2, currentName, `${site}${path}`));
  }

  return { '@type': 'BreadcrumbList', itemListElement: elements };
}

function crumb(position: number, name: string, item: string): Record<string, unknown> {
  return { '@type': 'ListItem', position, name, item };
}

function sectionName(key: string): string {
  if (key === 'guides') return 'Guides';
  return SECTIONS[key]?.name ?? 'Little Weekender';
}

function pagePath(pathname: string): string {
  const path = pathname.split('?')[0]?.split('#')[0] || '/';
  if (path === '/') return '/';
  const leaf = path.split('/').filter(Boolean).pop() ?? '';
  if (leaf.includes('.')) return path.startsWith('/') ? path : `/${path}`;
  const withSlash = path.endsWith('/') ? path : `${path}/`;
  return withSlash.startsWith('/') ? withSlash : `/${withSlash}`;
}
