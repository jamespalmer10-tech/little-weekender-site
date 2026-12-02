# Little Weekender

Weekly list of family events in Norfolk, for children aged 0–10. Static [Astro](https://astro.build) site for [littleweekender.co.uk](https://littleweekender.co.uk). No CMS. The weekly job is dropping one JSON file in and pushing.

## Update the events

The newsletter is already produced as a JSON file each week. The site reads that file as-is.

1. Save the file as `src/data/weeks/YYYY-MM-DD.json`. The date is the Monday of that week, for example `src/data/weeks/2026-11-23.json`.
2. Commit and push. Netlify rebuilds the site.

The homepage shows the week whose Monday–Sunday window contains today (UK time) at **build** time. If none does, it shows the most recent file. `/events` lists every event that is still to come, from every week file, with the same id kept once. Dates before today are left out at build time. Search and filters on `/events` run in the browser and are stored in the URL.

`excluded`, `blockers`, and each event’s `evidence` are never shown. Past issues stay on `/archive`.

Later, the workflow that already writes this JSON can commit it to `src/data/weeks/` for you. Pages call `getCurrentWeek()`, `getEvents()`, and `getUpcomingEvents()` in `src/lib/weeks.ts`. Point those functions at a Supabase table later and the components can stay as they are.

### Optional fields the loader will use when the newsletter adds them

Until then, `src/lib/weeks.ts` infers these in `applyDiscovery()` / `inferDiscoveryTags()`:

- `area_slug` — short town id, such as `sheringham`
- `age_min` and `age_max` — numbers, or null when there is no upper age
- `tags` — array of `indoor`, `outdoor`, `rainy-day`, `festive`
- `indoor` — boolean
- `image` — `{ url, alt, author, licence, licence_url }`

### Shape of the file

```json
{
  "meta": {
    "week_start": "2026-11-23",
    "week_end": "2026-11-29",
    "subject": "Lanterns, castles & penguins!",
    "intro": "Short standfirst under the heading.",
    "preview": "One sentence used as the page description."
  },
  "events": [],
  "also_this_week": [],
  "excluded": [],
  "blockers": []
}
```

Each event can include `id`, `area`, `emoji`, `colour`, `accent`, `name`, `when_label`, `dates` (ISO dates), `times`, `place`, `price`, `price_band` (`free` or `paid`), `ages`, `booking`, `availability`, `blurb`, `caveat`, `url`, and `evidence`. `colour` and `accent` are hex colours and are used on that event’s card. If `meta` omits the window, the Monday in the filename is used and the Sunday is assumed six days later. `subject` can also be called `title` or `headline`.

`src/data/weeks/2026-11-23.json` is the newsletter export for that week. Drop the next export in beside it; do not edit the inference code for a one-off.

## Run it locally

Node 22 or newer.

```bash
npm install
npm run dev
```

The dev server prints a local URL. `npm run build` writes the static site to `dist/`. `npm run preview` serves that folder.

Copy `.env.example` to `.env` if you want to try the signup form locally. Leave the value blank and the subscribe page explains that it is not connected.

## Deploying on Netlify

1. In Netlify, import this GitHub repo.
2. Build command: `npm run build`. Publish directory: `dist`. Both are already set in `netlify.toml`.
3. Add an environment variable named `PUBLIC_BREVO_FORM_ACTION` with the Brevo embedded-form action URL. Astro reads it at build time, so save it and redeploy.
4. To add a new week, drop `src/data/weeks/YYYY-MM-DD.json` (the Monday of that week) into the repo and push. Netlify rebuilds from that.

The live site is the Netlify project `littleweekender`, on the domain `littleweekender.co.uk`. `PUBLIC_BREVO_FORM_ACTION`, `PUBLIC_UMAMI_WEBSITE_ID`, and `PUBLIC_GOOGLE_SITE_VERIFICATION` are set in Netlify.

## Newsletter signup

The form posts straight to Brevo. There is no signup server in this repo. The same form is on the homepage, each event page, the archive, About, and `/subscribe`.

Set `PUBLIC_BREVO_FORM_ACTION` to the action URL from Brevo’s embedded form (it looks like a `https://…` address Brevo gives you). Do not invent one, and do not commit a real URL.

The fields are `EMAIL` and optional `FIRSTNAME`, which is what a standard Brevo form expects, plus a required consent checkbox. If your Brevo snippet uses different names or hidden inputs, change `src/components/SubscribeForm.astro` to match that snippet. Until the variable is set, the form is disabled and says signup isn’t available just now.

In Brevo, set the form’s success redirect URL to `https://littleweekender.co.uk/thank-you/`. That page asks people to confirm from their inbox, and it is left out of the sitemap.

`SubscribeForm` takes a `location` (sent with the signup analytics event) and a `compact` variant. `SignupSection` is the blush band around it. New guide pages should use `src/layouts/Guide.astro`, which adds that form at the bottom by default. Pass `location` (for example `guide-beaches`) when you want that page’s signups labelled on their own. It defaults to `guide`.

## Analytics

Cookieless [Umami](https://umami.is). Set `PUBLIC_UMAMI_WEBSITE_ID` in Netlify and redeploy. Optional `PUBLIC_UMAMI_SRC` overrides the script address (the default is `https://cloud.umami.is/script.js`). Leave the id blank and the script is left out of the build, so nothing breaks.

A Brevo form submission sends a `signup` event with the page `location`. Loading `/thank-you` sends `signup_complete`. Both no-op if the Umami script is missing. All of that lives in `src/components/Analytics.astro`.

## External links

Outbound `http` and `https` links open in a new tab (`target="_blank"` and `rel="noopener noreferrer"`) and get `utm_source=littleweekender`, `utm_medium=website`, and `utm_campaign` from the page. Links to `littleweekender.co.uk` and `www.littleweekender.co.uk`, relative paths, `#` anchors, `mailto:`, `tel:`, and `javascript:` stay in the same tab and do not get UTM parameters. `wa.me` share links open in a new tab and do not get UTM parameters, so the `?ref=share` address inside the message is left as it is. Existing `utm_source`, `utm_medium`, and `utm_campaign` values on a destination URL are kept. Other query parameters and hashes are kept too.

In an Astro template, use `src/components/ExternalLink.astro`. It calls `externalAnchor()` in `src/lib/externalLinks.ts`. The campaign is taken from the current path:

| Path | `utm_campaign` |
| --- | --- |
| `/` | `homepage` |
| `/events` and `/events/…` | `events` |
| `/archive` and `/archive/…` | `archive` |
| `/guides/<slug>` | that slug, for example `christmas-with-kids-norfolk-2026`, `days-out-in-holkham-with-kids`, or `things-to-do-in-wymondham-with-kids` |
| `/about`, `/subscribe`, `/thank-you` | `about`, `subscribe`, `thank-you` |

Pass `campaign` on `ExternalLink` when a page should use a different slug.

Markdown and MDX get the same treatment from the `rehypeExternalLinks` plugin in `astro.config.mjs` (the unified Markdown processor). The campaign follows the file: a page at `src/pages/guides/beaches.md` uses `beaches`. `src/middleware.ts` applies the same rules to rendered HTML in `astro dev` and `astro build`, so a plain `<a href="https://…">` on a new page is covered as well. After the build, `externalLinksIntegration` reads every `.html` file in `dist/` and applies the same rules again, so a shipped page cannot leave an external link without a new tab and UTM parameters.

## Search engines

`@astrojs/sitemap` publishes `/sitemap-index.xml` for `https://littleweekender.co.uk`. `public/robots.txt` points at it. `/thank-you` is `noindex` and filtered out of the sitemap. Every page has a canonical URL on `littleweekender.co.uk`.

Optional `PUBLIC_GOOGLE_SITE_VERIFICATION` and `PUBLIC_BING_SITE_VERIFICATION` add the verification meta tags when set. Paste the code only, not the whole tag. Bing uses `msvalidate.01`. Leave either one blank and that tag is left out.

## Still to supply

- A logo, if you want one. `public/favicon.svg` is a placeholder.
- The real weekly JSON, dropped over the seed file if any field in your export differs.
