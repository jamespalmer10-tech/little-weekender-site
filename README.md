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

When you are ready, attach the domain `littleweekender.co.uk` and point DNS at Netlify.

## Newsletter signup

The form posts straight to Brevo. There is no signup server in this repo.

Set `PUBLIC_BREVO_FORM_ACTION` to the action URL from Brevo’s embedded form (it looks like a `https://…` address Brevo gives you). Do not invent one, and do not commit a real URL.

The fields are `EMAIL` and optional `FIRSTNAME`, which is what a standard Brevo form expects, plus a required consent checkbox. If your Brevo snippet uses different names or hidden inputs, change `src/components/SubscribeForm.astro` to match that snippet. Until the variable is set, the form is disabled and the page says signup is not switched on yet.

## Still to supply

- The real Brevo form action URL.
- Final About copy (`src/pages/about.astro` is marked as a draft).
- A logo, if you want one. `public/favicon.svg` is a placeholder.
- The Netlify site, the environment variable, and DNS for littleweekender.co.uk.
- The real weekly JSON, dropped over the seed file if any field in your export differs.
