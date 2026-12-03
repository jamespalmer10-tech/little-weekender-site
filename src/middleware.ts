import { defineMiddleware } from 'astro:middleware';
import { campaignFromPathname, rewriteExternalAnchors } from './lib/externalLinks';

/**
 * Same rules in `astro dev` and `astro build`: every rendered HTML page,
 * including future templates that still use a plain `<a>`.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/html')) return response;

  const html = await response.text();
  const rewritten = rewriteExternalAnchors(html, campaignFromPathname(context.url.pathname));
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  return new Response(rewritten, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
