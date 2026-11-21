# Little Weekender

Weekly list of family events in Norfolk, for children aged 0–10. Static [Astro](https://astro.build) site for [littleweekender.co.uk](https://littleweekender.co.uk). No CMS. The weekly job is dropping one JSON file in and pushing.

## Update the events

The newsletter is already produced as a JSON file each week. The site reads that file as-is.

1. Save the file as `src/data/weeks/YYYY-MM-DD.json`. The date is the Monday of that week, for example `src/data/weeks/2026-11-23.json`.
2. Commit and push. Netlify rebuilds the site.

The homepage shows the week whose Monday–Sunday window contains today (UK time) at **build** time. If none does, it shows the most recent file. Rebuild during the week you want on the homepage, or whenever a new file lands.

`also_this_week` is a shorter list under the main cards. `excluded`, `blockers`, and each event’s `evidence` are never shown.

Events are grouped by the `dates` array. An event on four or more days in the week is listed once, under **All week**, so a daily opening is not repeated seven times.

Later, the workflow that already writes this JSON can commit it to `src/data/weeks/` for you. The pages do not read the files themselves. They call `getCurrentWeek()` and `getEvents()` in `src/lib/weeks.ts`. Point those functions at a Supabase table later and the components can stay as they are.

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

The seed file is the week of 23–29 November 2026. The original export was not in the workspace when the site was first built, so that file was filled from the issue subject and the organisers’ published listings. When you have the real export, drop it in over `src/data/weeks/2026-11-23.json`.

## Run it locally

Node 22 or newer.

```bash
npm install
npm run dev
```

The dev server prints a local URL. `npm run build` writes the static site to `dist/`. `npm run preview` serves that folder.

Copy `.env.example` to `.env` if you want to try the signup form locally. Leave the value blank and the subscribe page explains that it is not connected.

## Deploy to Netlify

`netlify.toml` sets the build command to `npm run build` and the publish directory to `dist`.

1. In Netlify, add this repo. The build settings can stay as they are in `netlify.toml`.
2. Add an environment variable named `PUBLIC_BREVO_FORM_ACTION` once you have the Brevo form address. Redeploy after saving it. Astro bakes public variables in at build time, so a later change needs a new build.
3. Attach the domain `littleweekender.co.uk` and point DNS at Netlify when you are ready.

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
