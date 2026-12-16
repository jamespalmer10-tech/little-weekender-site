// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import { eventImagesIntegration } from './src/lib/eventImage.ts';
import { eventJsonLdIntegration } from './src/lib/eventJsonLdCheck.ts';
import { externalLinksIntegration } from './src/lib/externalLinksIntegration.ts';
import { rehypeExternalLinks } from './src/lib/rehypeExternalLinks.ts';

// https://astro.build/config
export default defineConfig({
  site: 'https://littleweekender.co.uk',
  trailingSlash: 'always',
  output: 'static',
  build: {
    inlineStylesheets: 'always',
  },
  markdown: {
    // Rehype runs on the unified processor, for .md pages and for .mdx
    // when the MDX integration is added. Rendered HTML is also covered by
    // src/middleware.ts, in dev and in the production build.
    processor: unified({
      rehypePlugins: [rehypeExternalLinks],
    }),
  },
  integrations: [
    sitemap({
      filter: (page) =>
        !page.includes('/thank-you') && !page.includes('/refer') && !page.includes('/rewards/'),
    }),
    eventImagesIntegration(),
    externalLinksIntegration(),
    eventJsonLdIntegration(),
  ],
});
