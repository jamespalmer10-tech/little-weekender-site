# Little Weekender

Weekly list of family events in Norfolk, for children aged 0–10. Static [Astro](https://astro.build) site for [littleweekender.co.uk](https://littleweekender.co.uk). No CMS. The weekly job is dropping one JSON file in and pushing.

## Update the events

Newsletter Bot writes `events.json` each week. Import it, then commit the week file. `src/lib/weeks.ts` already reads that file, so a normal week needs no edit there.

```bash
npm run import-week -- path/to/events.json --dry-run
npm run import-week -- path/to/events.json
git add src/data/weeks/YYYY-MM-DD.json
git commit -m "Publish the week of YYYY-MM-DD"
git push
```

`--dry-run` checks the file and prints the week range, event count, also-this-week count, and any warnings. It does not write. The real run writes `src/data/weeks/<week_start>.json`. `--out` sets a different path. Netlify rebuilds the site from the push.

The importer accepts Newsletter Bot's export (`issue`, `window`, `subject`, `preheader`, `events`, `also_this_week`) and a file that is already in the shape below. `window` is `YYYY-MM-DD..YYYY-MM-DD`.

It exits with an error when the week dates are not real ISO dates, there is no event, an event is missing a title, town, price, or age, or a link is not `http` or `https`. It strips `evidence`, `considered_not_used`, `excluded`, `blockers`, and `utm_content` (including a `utm_content` query parameter on a URL). It also exits with an error when the output contains the founder name (`james` or `james palmer`). `--allow-name` publishes that mention anyway.

`npm run test:import-week` runs the importer checks against `scripts/fixtures/2026-11-30-events.json`.

The homepage shows the week whose Monday–Sunday window contains today (UK time) at **build** time. If none does, it shows the most recent file. `/events` lists every event that is still to come, from every week file, with the same id kept once. Dates before today are left out at build time. Search and filters on `/events` run in the browser and are stored in the URL. Past issues stay on `/archive`.

Pages call `getCurrentWeek()`, `getEvents()`, and `getUpcomingEvents()` in `src/lib/weeks.ts`. Point those functions at a Supabase table later and the components can stay as they are.

### Canonical week file

`src/data/weeks/YYYY-MM-DD.json`, where the filename is `meta.week_start`:

```json
{
  "meta": {
    "newsletter": "Little Weekender",
    "site": "https://littleweekender.co.uk",
    "week_start": "2026-11-30",
    "week_end": "2026-12-06",
    "timezone": "Europe/London",
    "subject": "Subject line of the issue",
    "preheader": "Inbox preview text",
    "intro": "Standfirst under the heading",
    "preview": "Page description"
  },
  "events": [],
  "also_this_week": []
}
```

`subject` and `preheader` become `meta.subject`, `meta.intro`, and `meta.preview`. An existing `intro` or `preview` is kept.

Each event, and each `also_this_week` entry, is written in the same shape:

- `id` — the export id, or the `utm_content` slug when there is no id. The `utm_content` field itself is not written.
- `name` — `title` or `name`.
- `blurb` — `hook`, then `blurb`, `description`, `summary`, or `text`.
- `dates` — ISO days inside the issue week. An existing `dates` array is kept and clipped to that week. Otherwise `day` plus the schedule is expanded: `daily` / `every day` / `no closed` fills the run from `day` (or `from`) through `until` or the end of the week; `weekends` keeps Saturdays and Sundays; `Sat 5 & Sun 6` stays those days.
- `when_label` — `when_label`, `when`, or `when_short`. When both `when` and `when_short` exist, `when_short` is `times`.
- `area` and `place` — `area`, `place`, `venue`, or `town`. A short `also_this_week` title can supply the place after the last comma.
- `price`, `price_band`, and `price_tier` — `price_tier` is `free`, `under5`, or `paid`. Featured events need a price. An also-this-week line with no price is kept as `Check when you book`.
- `ages`, `age_min`, `age_max` — `age` or `ages`, plus numeric bounds. `age_max` is null when there is no upper age. Featured events need an age. An also-this-week line with no age is kept as `All ages`.
- `booking` and `availability`.
- `caveat` — `caveat`, or `facts` when caveat is empty. A warning is printed when those research notes still read like internal copy.
- `url` — `http` or `https` only.
- `image` — `{ url, alt, author, licence, licence_url, source_page }` from `image` or `img`. A colour tile's emoji and background become `emoji` and `colour`.
- `tags` and `indoor` — taken from the export when present. Otherwise they are guessed the same way `src/lib/weeks.ts` guesses them (`indoor`, `outdoor`, `rainy-day`, `festive`). `indoor` is true or false, and omitted when unknown.
- `pick` — kept when the export sets it.

`colour` and `accent` are hex colours on the event card. The loader still fills `area_slug` and any omitted age, tag, or image alt when a hand-written file leaves them out. If `meta` omits the window, the Monday in the filename is used and the Sunday is assumed six days later. `subject` can also be called `title` or `headline`.

`src/data/weeks/2026-11-23.json` and `src/data/weeks/2026-11-30.json` are the weeks already on the site. Import the next `events.json` beside them.

## Run it locally

Node 22 or newer.

```bash
npm install
npm run dev
```

The dev server prints a local URL. `npm run build` writes the static site to `dist/`. `npm run preview` serves that folder. `npm run test:import-week` checks the weekly importer.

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

## Search engines

`@astrojs/sitemap` publishes `/sitemap-index.xml` for `https://littleweekender.co.uk`. `public/robots.txt` points at it. `/thank-you` is `noindex` and filtered out of the sitemap. Every page has a canonical URL on `littleweekender.co.uk`.

Optional `PUBLIC_GOOGLE_SITE_VERIFICATION` and `PUBLIC_BING_SITE_VERIFICATION` add the verification meta tags when set. Paste the code only, not the whole tag. Bing uses `msvalidate.01`. Leave either one blank and that tag is left out.

## Still to supply

- A logo, if you want one. `public/favicon.svg` is a placeholder.
- The real weekly JSON, dropped over the seed file if any field in your export differs.
