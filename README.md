# Little Weekender

Weekly list of family events in Norfolk, for children aged 0–10. Static [Astro](https://astro.build) site for [littleweekender.co.uk](https://littleweekender.co.uk). No CMS. The weekly job is dropping one JSON file in and pushing.

## Weekly schedule

The newsletter goes out every Thursday evening at 19:30, covering Friday to Thursday, with the weekend first. A new issue is keyed by the Friday, so the first one is `/archive/2026-12-11/` and the label is `Fri 11 – Thu 17 Dec`.

Newsletter Bot hands `events.json` over by Thursday 12:00. For the first issue that file is `/workspace/little-weekender/2026-12-11/events.json`. Import it and publish so the site is live by Thursday 18:00. The email sends at 19:30.

| When | What |
| --- | --- |
| Thu 10 Dec 2026, 19:30 | First Thursday issue. Covers Fri 11 – Thu 17 Dec. Archive key `2026-12-11`. |
| Tue 22 Dec 2026 | Festive issue, if it runs. Irregular: set `window` (or `week_start` and `week_end`) and, if you want, `label` in `events.json`. It is not forced into a Friday–Thursday span. |
| From Thu 7 Jan 2027 | Thursday issues each week, same Friday–Thursday window, sent at 19:30. |

The Wednesday 9 December catch-up is cancelled. There is no issue for Mon 7 – Sun 13 Dec, and no `2026-12-07` file. The homepage still selects `2026-12-11` once that file is published: the issue whose dates contain today, or the next issue when today falls in the gap after `2026-11-30`.

Older issues stay Monday–Sunday, keyed by the Monday (`2026-11-23`, `2026-11-30`). Importing those files again keeps their windows and their long date labels.

## Update the events

Newsletter Bot writes `events.json` each week. Import it, then commit the week file. `src/lib/weeks.ts` already reads that file, so a normal week needs no edit there.

```bash
npm run import-week -- path/to/events.json --dry-run
npm run import-week -- path/to/events.json
git add src/data/weeks/YYYY-MM-DD.json
git commit -m "Publish the week of YYYY-MM-DD"
git push
```

`--dry-run` checks the file and prints the week range, event count, also-this-week count, and any warnings. It does not write. The real run writes `src/data/weeks/<week_start>.json`. `--out` sets a different path. Netlify rebuilds the site from the push. Events are written in date order, so a Friday–Thursday issue lists Friday, then the weekend, then Monday to Thursday.

The importer accepts Newsletter Bot's export (`issue`, `window`, `subject`, `preheader`, `events`, `also_this_week`) and a file that is already in the shape below. `window` is `YYYY-MM-DD..YYYY-MM-DD`.

It exits with an error when the week dates are not real ISO dates, there is no event, an event is missing a title, town, price, or age, or a link is not `http` or `https`. It strips `evidence`, `considered_not_used`, `excluded`, `blockers`, and `utm_content` (including a `utm_content` query parameter on a URL). It also exits with an error when the output contains the founder name (`james` or `james palmer`). `--allow-name` publishes that mention anyway.

Every event, including each `also_this_week` line, needs a photo. The importer reads `image_url`, `image_alt`, and `image_credit`, and still accepts an `image` or `img` object with `url`, `alt`, `author`, `licence`, `licence_url`, and `source_page`. It downloads `image_url`, resizes it to at most 800 pixels wide, saves a WebP file at `public/event-images/<id>-<week_start>.webp`, and writes that local path into the week file. Older issues keep their own image files. The remote URL is not stored. The import exits with a non-zero status and a list of the offending events when any event has no `image_url`, `image_alt` is missing, or a download fails. Nothing is written in that case. `--allow-missing-images` is the only way past a missing `image_url`, and it still prints a loud warning: the site build refuses a week file that has no local image. `--dry-run` checks the same rules and does not write the week file or the images.

`npm run test:import-week` runs the importer checks against `scripts/fixtures/2026-11-30-events.json`.

The homepage shows the newest published issue that starts today or tomorrow (UK time) at **build** time, so a Thursday build shows the issue that starts on Friday. If the next file is further off than that, the issue whose window contains today is shown. If today falls in a gap before the next file, that next issue is shown. If every issue is in the past, the latest file stays up. Daily additions in `src/data/daily-events.json` stay off the weekly issue and the archive. They appear on `/events`, area pages, this-weekend when they fall on that weekend, and in a homepage block under the weekly list. `/events` lists every event that is still to come, from every week file and from daily additions, with the same id kept once, soonest first. “This week” on `/events` is the Friday–Thursday span that contains today, so the weekend comes before Monday. Dates before today are left out at build time. Search and filters on `/events` run in the browser and are stored in the URL. Past issues stay on `/archive`. On a Friday-start issue, Friday, Saturday and Sunday are listed before the All week block, then Monday to Thursday. An event that runs only on those weekdays is shown on its first day, not above the weekend. Monday–Sunday archives still open with All week, then the days in date order.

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

`subject` and `preheader` become `meta.subject`, `meta.intro`, and `meta.preview`. An existing `intro` or `preview` is kept. New issues set `week_start` to the Friday and `week_end` to the Thursday (`2026-12-11` to `2026-12-17` is `Fri 11 – Thu 17 Dec`). `2026-11-23.json` and `2026-11-30.json` stay Monday–Sunday.

Each event, and each `also_this_week` entry, is written in the same shape:

- `id` — the export id, or the `utm_content` slug when there is no id. The `utm_content` field itself is not written.
- `name` — `title` or `name`.
- `blurb` — `hook`, then `blurb`, `description`, `summary`, or `text`.
- `dates` — ISO days inside the issue week. An existing `dates` array is kept and clipped to that week. Otherwise `day` plus the schedule is expanded: `daily` / `every day` / `no closed` fills the run from `day` (or `from`) through `until` or the end of the week; `weekends` keeps Saturdays and Sundays; `Sat 5 & Sun 6` stays those days.
- `when_label` — `when_label`, `when`, or `when_short`. When both `when` and `when_short` exist, `when_short` is `times`.
- `area` and `place` — `area`, `place`, `venue`, or `town`. A short `also_this_week` title can supply the place after the last comma.
- `lat` and `lng` — optional on the export. When they are present and fall inside Norfolk (including the Suffolk and Fen border), they are kept. Otherwise the importer looks up the venue in `src/data/venues.ts` and copies that pin. If the venue is unknown it uses a town or postcode from `src/data/areas.ts` and prints a warning. If neither matches, it prints `venue is not in the lookup` and leaves the coordinates off. A current event still has to end up with coordinates: `src/lib/weeks.ts` stops the build when an upcoming event has none.
- `price`, `price_band`, and `price_tier` — `price_tier` is `free`, `under5`, or `paid`. Featured events need a price. An also-this-week line with no price is kept as `Check when you book`.
- `ages`, `age_min`, `age_max` — `age` or `ages`, plus numeric bounds. `age_max` is null when there is no upper age. Featured events need an age. An also-this-week line with no age is kept as `All ages`.
- `booking` and `availability`.
- `caveat` — `caveat`, then `public_note` or `visitor_note`. `facts` is used only when those are empty, and internal research lines are removed first: sales status, availability enums, lowPrice/highPrice, “page unchanged”, “re-checked”, “verified”, evidence URLs, and dates of checks. A warning is printed when the published copy still reads like internal notes.
- `url` — `http` or `https` only.
- `image` — `{ src, width, height, alt, credit, author, licence, licence_url, source_page }`. `src` is a local path such as `/event-images/blickling-woolly.webp`. It is filled from `image_url` (or `image.url` / `img.url`), `image_alt` (or `image.alt` / `img.alt` / `alt`), and `image_credit` (or author and licence, written as `Photo: Author / CC BY-SA 2.0`). A colour tile's emoji and background become `emoji` and `colour`, but a tile is not a photo: the event still needs `image_url` and `image_alt`.
- `tags` and `indoor` — taken from the export when present. Otherwise they are guessed the same way `src/lib/weeks.ts` guesses them (`indoor`, `outdoor`, `rainy-day`, `festive`). `indoor` is true or false, and omitted when unknown.
- `pick` — kept when the export sets it.
- `featured` — kept when the export sets it. That event is written first, ahead of date order, and the homepage, events list, and issue page show it as the lead card.

`colour` and `accent` are hex colours on the event card. The loader still fills `area_slug` and any omitted age or tag when a hand-written file leaves them out. It does not invent image alt text. `npm run build` fails if any event in a week file lacks a local `/event-images/*.webp` file, alt text, or width and height. The filename is `meta.week_start`. A new issue’s start is the Friday. If `week_end` is missing, six days are added: Sunday when the start is a Monday, Thursday when it is a Friday. If `window` and both dates are missing, the importer uses the Friday–Thursday week that contains the earliest event day. An explicit `window` (`YYYY-MM-DD..YYYY-MM-DD`), or `week_start` and `week_end`, is kept as written, including a Tuesday festive issue. Optional `label` (also `range_label` or `week_label`) replaces the computed range on the site. `subject` can also be called `title` or `headline`.

Commit the WebP files in `public/event-images/` with the week file. The site does not hotlink image hosts.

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
4. To add a new week, drop `src/data/weeks/YYYY-MM-DD.json` into the repo and push. `YYYY-MM-DD` is the Friday the issue starts. Older Monday–Sunday issues stay keyed by their Monday. Netlify rebuilds from that push.

The live site is the Netlify project `littleweekender`, on the domain `littleweekender.co.uk`. `PUBLIC_BREVO_FORM_ACTION`, `PUBLIC_UMAMI_WEBSITE_ID`, and `PUBLIC_GOOGLE_SITE_VERIFICATION` are set in Netlify.

## Newsletter signup

The form posts to `/.netlify/functions/subscribe`. That function checks a honeypot, rate-limits by a salted hash of the IP (the address is not stored), and creates the contact on `BREVO_LIST_ID` with the Brevo API. A new subscriber is sent to `/thank-you/`. `/check-your-inbox` redirects there. The same form is on the homepage, each event page, the archive, guides, and `/subscribe`.

Set `PUBLIC_BREVO_FORM_ACTION` to the action URL from Brevo’s embedded form (it looks like a `https://…` address Brevo gives you). Do not invent one, and do not commit a real URL.

The fields are `EMAIL` and optional `FIRSTNAME`, which is what a standard Brevo form expects, plus a required consent checkbox. If your Brevo snippet uses different names or hidden inputs, change `src/components/SubscribeForm.astro` to match that snippet. Until the variable is set, the form is disabled and says signup isn’t available just now.

`/thank-you/` says you’re in. If the address includes `?code=`, it shows that person’s link. Without a code it says the personal link is on its way by email. The page is left out of the sitemap.

Signups are single opt-in. The function does not call Brevo’s double opt-in endpoint, so a new address is on the list straight away. See the cutover checklist at the end of this file before merging.

Every signup form sends a hidden `REFERRED_BY` field when the visitor arrived through a personal `?ref=` link. The field stays out of the post when there is no code, so an empty value is not written over an existing one. Create the `REFERRED_BY` contact attribute in Brevo before relying on it. Brevo only stores a hidden field when an attribute with that name exists.

`SubscribeForm` takes a `location` (sent with the signup analytics event) and a `compact` variant. `SignupSection` is the blush band around it. New guide pages should use `src/layouts/Guide.astro`, which adds that form at the bottom by default. Pass `location` (for example `guide-beaches`) when you want that page’s signups labelled on their own. It defaults to `guide`.

## Referral programme

Subscribers share `https://littleweekender.co.uk/subscribe?ref=CODE`. A first-touch cookie remembers that code for 60 days, a Netlify function writes it onto the new Brevo contact, and the referrer’s count goes up only after the new person is on the list. Reward emails are Brevo automations. Nothing here calls a paid referral product.

The form still posts to Brevo. The function is the webhook, and it can also accept a subscribe post if you point a form at it later.

### Pages

| Page | What it is |
| --- | --- |
| `/refer/` | Personal progress page. `?code=` shows the count, the copy button, WhatsApp and email share, the five-step ladder, the opt-in, and the Top Norfolk Referrers list. `noindex`. |
| `/thank-you/` | Page after signup. `?code=` shows that person’s link, WhatsApp and email share. Without a code, the link is on its way by email. |
| `/rewards/norfolk-family-activity-pack.pdf` | Printable 8-page Norfolk Family Activity Pack, the 1-referral reward. |
| `/rewards/activity-pack/` | Short `noindex` page that links to that PDF. |
| `/rewards/secret-list/` | The Secret List, the 3-referral reward. `noindex, nofollow`, and left out of the sitemap. |

Both reward URLs stay out of the menu and the sitemap. `/rewards/secret-list/` is `noindex, nofollow`.

### Environment variables

Set these in Netlify (Site configuration → Environment variables). Do not commit them. Deploy previews need them too if you want the live count on a preview; without `BREVO_API_KEY` the functions return HTTP 503 with `"demo": true` and the pages still render.

| Variable | Required | Purpose |
| --- | --- | --- |
| `BREVO_API_KEY` | Yes, for live credits | Brevo API key that can read and update contacts. |
| `BREVO_LIST_ID` | Recommended | Numeric list id. Credits run when a contact joins this list. If it is empty, any list addition counts. |
| `BREVO_WEBHOOK_SECRET` | Recommended | Shared secret. Send it as `Authorization: Bearer <secret>` or `X-Webhook-Secret`. `X-Brevo-Webhook-Secret` is still accepted. When this is set, a webhook call with a missing or wrong secret is rejected. Do not put the secret in the URL. |
| `BREVO_WEBHOOK_ALLOW_QUERY_SECRET` | No | Temporary cutover flag. Set it to `true` only while Brevo still sends the secret as `?secret=` or `?token=`. Any other value, including leaving it unset, rejects those query secrets. Each use logs a warning that does not include the secret or the request URL. Turn it off after the header cutover and the secret rotation below. |
| `BREVO_DOUBLE_OPT_IN` | No | Unused by the signup function. Leave it unset. Do not set it to `true`. |
| `BREVO_DOI_TEMPLATE_ID` | No | Unused. The confirmation template is not sent. |
| `SUBSCRIBE_IP_SALT` | Recommended | Mixed into the signup rate-limit hash. Unset uses a process-local salt. The hash is not stored. |
| `LEADERBOARD_MIN_COUNT` | No | Minimum confirmed referrals for the public list. Default `3`. `?min=` or `?threshold=` on the leaderboard URL overrides it. |

`PUBLIC_BREVO_FORM_ACTION` is unchanged and is still the embedded form action.

### Brevo contact attributes

Create these on the contact before enabling the webhook. The function will not invent them, and an update fails closed if one is missing.

| Attribute | Type | Use |
| --- | --- | --- |
| `REFERRAL_CODE` | text | 8-character code. Letters and digits, with no `0`, `O`, `1`, `I` or `l`. |
| `REFERRAL_COUNT` | number | Confirmed referrals. Starts at 0. |
| `REFERRED_BY` | text | The referrer’s code, stored on the new contact. |
| `REFERRAL_CREDITED` | boolean | Set once a signup has been counted or refused, so the same person cannot be counted twice. |
| `LEADERBOARD_OPT_IN` | boolean | `true` when they asked to be named. |
| `LEADERBOARD_NAME` | text | First name shown on the list. |
| `LEADERBOARD_TOWN` | text | Optional town. |
| `LEADERBOARD_LINK` | text | Optional `http` or `https` link. |
| `REFERRAL_CREDIT_LOG` | text, optional | Recent credit times, used to hold a burst for a manual check. If you skip it, credits still work and the burst check is best-effort. |

A referral is ignored when it is the same person, a disposable inbox, an unknown code, or a contact that was already on the list. Five credits in ten minutes, or 30 in a day, are held: the new contact is marked processed and the count is not increased, so you can add one by hand if it was genuine.

### Webhook

In Brevo, add a marketing webhook. The URL has no secret on it:

`https://littleweekender.co.uk/.netlify/functions/referral-webhook`

Subscribe to **contact added to a list** (`listAddition`) and **contact updated** (`contactUpdated`). The function reads `REFERRED_BY` from the contact record. It does not trust a referrer code sent in the webhook body.

Send `BREVO_WEBHOOK_SECRET` in a header, not in the query string. Brevo can do that in either of these ways:

- `auth: { "type": "bearer", "token": "<secret>" }` sends `Authorization: Bearer <secret>`.
- `headers: [{ "key": "X-Webhook-Secret", "value": "<secret>" }]` sends that custom header.

The function compares the header with `crypto.timingSafeEqual` on equal-length buffers. A missing or wrong secret is HTTP 401. It does not log the secret, the request URL, or any header that carries the secret.

#### Cut over from a query-string secret

If the live webhook still has `?secret=` or `?token=` on the URL, do these steps in order. Set the flag before this version is deployed, or those calls start returning 401.

1. In Netlify, under Site configuration → Environment variables, set `BREVO_WEBHOOK_ALLOW_QUERY_SECRET` to `true`. Redeploy. The current query-string webhook keeps working. Each time that fallback is used, the function logs a warning. The warning does not include the secret or the request URL.

2. Update the Brevo webhook with `PUT /v3/webhooks/{id}`. Look up `{id}` with `GET /v3/webhooks`. Send the API key in the `api-key` header. Point `url` at the function with no query string, and send the current secret with `auth` or `headers`. Do not commit the API key or the secret.

   Bearer token:

   ```bash
   curl --request PUT "https://api.brevo.com/v3/webhooks/WEBHOOK_ID" \
     --header "api-key: $BREVO_API_KEY" \
     --header "content-type: application/json" \
     --data '{
       "url": "https://littleweekender.co.uk/.netlify/functions/referral-webhook",
       "events": ["listAddition", "contactUpdated"],
       "auth": { "type": "bearer", "token": "<secret>" }
     }'
   ```

   Custom header instead of `auth`:

   ```bash
   curl --request PUT "https://api.brevo.com/v3/webhooks/WEBHOOK_ID" \
     --header "api-key: $BREVO_API_KEY" \
     --header "content-type: application/json" \
     --data '{
       "url": "https://littleweekender.co.uk/.netlify/functions/referral-webhook",
       "events": ["listAddition", "contactUpdated"],
       "headers": [{ "key": "X-Webhook-Secret", "value": "<secret>" }]
     }'
   ```

3. Rotate the secret. Generate a new value, set `BREVO_WEBHOOK_SECRET` in Netlify to that value, and `PUT` the webhook again with the same new value in `auth.token` or the `X-Webhook-Secret` header. Redeploy so the function loads the new secret. A query string that still has the old secret no longer matches.

4. Set `BREVO_WEBHOOK_ALLOW_QUERY_SECRET` to `false`, or delete it, and redeploy. Query secrets are then rejected. Confirm a list addition still returns 200, and that the query-fallback warning has stopped.

The same URL accepts a direct subscribe (`EMAIL`, `FIRSTNAME`, `REFERRED_BY` or `ref`, and `consent`). A normal form post is redirected to `/thank-you/?code=`. JSON callers get `{ code, referralUrl }`. The public forms still post to Brevo.

Other routes:

- `GET /.netlify/functions/referral-status?code=CODE` returns the count, the ladder, the personal link, and that person’s leaderboard choices. It does not return an email address.
- `POST` the same URL with `{ code, optIn, name, town, link }` to save the opt-in.
- `GET /.netlify/functions/referral-leaderboard` returns the opted-in list as JSON.
- Add `?format=html` or `?format=md` for a snippet you can paste into the weekly footer. `?min=3` changes the threshold. The response is cached for a minute.

A leaderboard row is a first name or display name, the count, an optional town and an optional link. Email addresses are not included.

### Backfill

Run this once, after the attributes exist, so the current list has codes before the first footer goes out. From the repo root:

```bash
BREVO_API_KEY=... node scripts/backfill-referral-codes.mjs --dry-run
BREVO_API_KEY=... node scripts/backfill-referral-codes.mjs
```

The dry run only prints totals. The real run sets a code and `REFERRAL_COUNT=0` where they are missing, and leaves existing codes and counts alone.

### Brevo automations

Create five automations, each set to send once, when `REFERRAL_COUNT` is at least:

| Count | Reward |
| --- | --- |
| 1 | Norfolk Family Activity Pack. Link to `https://littleweekender.co.uk/rewards/norfolk-family-activity-pack.pdf`. |
| 3 | The Secret List. Link to `https://littleweekender.co.uk/rewards/secret-list/`. |
| 5 | Sticker set. Ask for a UK postal address, and use it only to post the pack. |
| 10 | Monthly family-ticket draw. An entry, not a guaranteed ticket. |
| 25 | Quarterly season-pass draw. An entry, not a guaranteed ticket. |

Check that a jump from 0 to 3 still sends the earlier rewards. Merge tags for the footer and the welcome note:

- Link: `https://littleweekender.co.uk/subscribe?ref={{ contact.REFERRAL_CODE }}`
- Count: `{{ contact.REFERRAL_COUNT }}`
- Progress page: `https://littleweekender.co.uk/refer/?code={{ contact.REFERRAL_CODE }}`

WhatsApp and email buttons can use the same wording as the thank-you page. Put the sender’s code in the link, and add `utm_source`, `utm_medium=share`, `utm_campaign=referral` and `utm_content` so you can tell the footer from the website.

Preview the site before it goes live. Try two inboxes you control: signup, confirm, count, thank-you buttons, `/refer/`, the opt-in, and one milestone email.

## Find a place

The homepage hero asks “Where in Norfolk?”. Typing a town, village or postcode (NR1–NR35, PE30–PE38, IP20–IP27, and a full postcode such as NR25 6AB) matches `src/data/areas.ts` in the browser. “Find days out” sorts current events and guides by distance and shows “about X miles”. “Use my location” calls the browser’s geolocation only after the click. If permission is denied, the location is unavailable, or it times out, the page stays usable: an inline note explains what happened and the cursor moves to the text field. Distance is calculated locally.

A known town never ends on an empty list. If nothing is in Holt, the page says “Nothing in Holt this week — here's what's on nearby in North Norfolk” and lists other days out in that hub, nearest first. The same fallback runs on `/events` when a place search would otherwise match nothing. Guides are pinned in `src/data/guides.ts`. There are no `/areas/` pages. The seven hubs (`norwich`, `north-norfolk`, `broads`, `great-yarmouth-east-coast`, `west-norfolk`, `breckland`, `south-norfolk`) are only used to group nearby results.

`Permissions-Policy` allows geolocation for this site (`geolocation=(self)`) and still blocks the camera and microphone. The content security policy already allows a same-origin POST (`connect-src 'self'`). Geolocation does not need another host. Coordinates are not put in the URL, and they are not sent to Umami or the first-party search log.

## Analytics

Cookieless [Umami](https://umami.is). Set `PUBLIC_UMAMI_WEBSITE_ID` in Netlify and redeploy. Optional `PUBLIC_UMAMI_SRC` overrides the script address (the default is `https://cloud.umami.is/script.js`). Leave the id blank and the script is left out of the build, so nothing breaks.

A Brevo form submission sends a `signup` event with the page `location`. Loading `/thank-you` sends `signup_complete`. Both no-op if the Umami script is missing. All of that lives in `src/components/Analytics.astro`.

Location search sends two more custom events, from the homepage and from `/events`. They also no-op if Umami is missing. Neither event includes coordinates, raw or rounded.

`location_search` fires when someone submits the homepage search, lands on the homepage with `?q=`, picks a typeahead suggestion (debounced), changes the `/events` search or filters in the page (debounced, including the first load of a filtered URL), or later uses an area-hub Where field. Properties:

| Property | Value |
| --- | --- |
| `query` | Trimmed, lowercased, spaces collapsed, cut at 60 characters. A suggestion uses its label. |
| `source` | `homepage`, `events`, or `areas` |
| `matched_hub` | One of the seven hub slugs, or `none` |
| `matched_town` | Canonical town, or `none` |
| `result_count` | How many days out are shown |
| `zero_results` | `true` or `false` |
| `near_me` | `true` when this search came from Use my location |

`location_near_me` fires on every Use my location click, including when the browser refuses. Properties:

| Property | Value |
| --- | --- |
| `status` | `granted`, `denied`, `unavailable`, or `timeout` |
| `matched_hub` | Nearest hub after a granted fix, otherwise `none` |
| `result_count` | Included when a search ran |

Read them in Umami Cloud → littleweekender website → Events. The event names are `location_search` and `location_near_me`. Open an event to see the properties under event data.

The same rows are available from the Umami API at `/websites/{id}/event-data/*` with a read-only API key. `{id}` is `PUBLIC_UMAMI_WEBSITE_ID`. On Umami Cloud the base is `https://api.umami.is/v1`, for example `GET /websites/{id}/event-data/events`. Do not put coordinates in those calls. The key is not stored in this repo.

### First-party search log

Each `location_search` and `location_near_me` event is also posted to this site, including when the Umami script is absent. The Umami call itself is unchanged. The browser sends `navigator.sendBeacon` to `POST /api/search-log`, and falls back to `fetch` with `keepalive` if the beacon is not queued. A failure is ignored. The page does not wait on it.

The body is the event name, a client timestamp (`client_ts`), and the same properties as the Umami event. `query` is trimmed and cut at 100 characters (Umami still cuts it at 60 before that). Coordinates and any other field are stripped before the request is sent. `navigator.webdriver` skips the post. This site does not read Do Not Track or Global Privacy Control, so those signals are not consulted.

The write function accepts POST JSON from `littleweekender.co.uk`, `www.littleweekender.co.uk`, `littleweekender.netlify.app`, or a deploy-preview or branch host such as `deploy-preview-12--littleweekender.netlify.app`. It checks the event name and property types again, adds `received_at` (UTC ISO), and drops common bots and headless browsers. It does not store the IP or the user agent. A visitor can send at most 60 events an hour. The counter is in memory on that function instance, keyed by a SHA-256 of `SEARCH_LOG_IP_SALT`, the UTC date, and the IP. The hash is not written down. If `SEARCH_LOG_IP_SALT` is unset, a built-in fallback salt is used and the function logs that once, without the salt. An accepted event is one blob in the Netlify Blobs store `search-log`, at `YYYY-MM-DD/<received_at>-<random>`, so two writes cannot overwrite each other. The response is 204.

Production writes to the site-wide store. A deploy preview or branch deploy writes to a deploy-scoped store of the same name, so a preview cannot read or seed the live log. A scheduled function deletes blobs older than 180 days at 03:15 UTC. It runs on the published production deploy only.

`GET /api/search-log?from=YYYY-MM-DD&to=YYYY-MM-DD` returns `{ from, to, count, events }`, sorted by `received_at`. The range is inclusive and at most 31 days. With no dates, it is the last 14 UTC days. The request needs `Authorization: Bearer <SEARCH_LOG_READ_TOKEN>`. If that variable is unset, or the token does not match, the response is 401. The comparison is constant-time. The response sets `Cache-Control: no-store` and does not send CORS headers.

Set these in Netlify under Site configuration → Environment variables, with Functions scope, then redeploy. Do not commit them.

| Variable | Required | Purpose |
| --- | --- | --- |
| `SEARCH_LOG_READ_TOKEN` | Yes, to read | Bearer token for `GET /api/search-log`. Unset means every read is 401. |
| `SEARCH_LOG_IP_SALT` | Recommended | Secret mixed into the daily rate-limit hash. Unset uses a built-in fallback. |
| `LW_BASE_URL` | No | Base URL for the read script. Default `https://littleweekender.co.uk`. |

Authorised reads do not work until `SEARCH_LOG_READ_TOKEN` is set in Netlify.

From the repo root, with the token already in the environment:

```bash
node scripts/read-search-log.mjs --days 14
node scripts/read-search-log.mjs --from 2026-11-22 --to 2026-12-05 --summary
```

The script prints the JSON. `--summary` adds the top queries, the zero-result queries, and the hub counts. `--days` defaults to 14 and cannot be more than 31. Point `LW_BASE_URL` at a deploy preview to read that preview’s own store. The script does not print the token, and it does not follow a redirect with the token attached.

## External links

Outbound `http` and `https` links open in a new tab (`target="_blank"` and `rel="noopener noreferrer"`) and get `utm_source=littleweekender`, `utm_medium=website`, and `utm_campaign` from the page. Links to `littleweekender.co.uk` and `www.littleweekender.co.uk`, relative paths, `#` anchors, `mailto:`, `tel:`, and `javascript:` stay in the same tab and do not get UTM parameters. `wa.me` share links open in a new tab and do not get UTM parameters, so the `?ref=share` address inside the message is left as it is. Existing `utm_source`, `utm_medium`, and `utm_campaign` values on a destination URL are kept. Other query parameters and hashes are kept too.

In an Astro template, use `src/components/ExternalLink.astro`. It calls `externalAnchor()` in `src/lib/externalLinks.ts`. The campaign is taken from the current path:

| Path | `utm_campaign` |
| --- | --- |
| `/` | `homepage` |
| `/events` and `/events/…` | `events` |
| `/archive` and `/archive/…` | `archive` |
| `/guides` | `guides` |
| `/guides/<slug>` | that slug, for example `christmas-with-kids-norfolk-2026`, `days-out-in-holkham-with-kids`, or `things-to-do-in-wymondham-with-kids` |
| `/about`, `/subscribe`, `/thank-you` | `about`, `subscribe`, `thank-you` |

Pass `campaign` on `ExternalLink` when a page should use a different slug.

Markdown and MDX get the same treatment from the `rehypeExternalLinks` plugin in `astro.config.mjs` (the unified Markdown processor). The campaign follows the file: a page at `src/pages/guides/beaches.md` uses `beaches`. `src/middleware.ts` applies the same rules to rendered HTML in `astro dev` and `astro build`, so a plain `<a href="https://…">` on a new page is covered as well. After the build, `externalLinksIntegration` reads every `.html` file in `dist/` and applies the same rules again, so a shipped page cannot leave an external link without a new tab and UTM parameters.

## Search engines

`@astrojs/sitemap` publishes `/sitemap-index.xml` for `https://littleweekender.co.uk`. `public/robots.txt` points at it. `/thank-you`, `/refer` and `/rewards/` are `noindex` and filtered out of the sitemap. Every page has a canonical URL on `littleweekender.co.uk`.

Optional `PUBLIC_GOOGLE_SITE_VERIFICATION` and `PUBLIC_BING_SITE_VERIFICATION` add the verification meta tags when set. Paste the code only, not the whole tag. Bing uses `msvalidate.01`. Leave either one blank and that tag is left out.

## Single opt-in cutover

Do these in Brevo after this version is deployed. Do not do them before, or the live form still posts to the old embed and the new page is not what people see. This repo does not change the Brevo account.

1. Deploy this version. New signups from the website call `/.netlify/functions/subscribe` and are added to `BREVO_LIST_ID` immediately.
2. In Netlify, leave `BREVO_DOUBLE_OPT_IN` unset. If it is `true`, delete it. `BREVO_DOI_TEMPLATE_ID` is no longer used.
3. In Brevo, open the embedded signup form → Settings → subscription confirmation. Turn off double confirmation. Choose simple confirmation, or no confirmation email from the form itself. The website no longer posts to that form.
4. Welcome email: Marketing → Automations. If the welcome message starts on “double opt-in confirmed”, “subscription confirmed”, or the DOI template, change the trigger to **Contact added to a list** and choose the same list as `BREVO_LIST_ID`. Keep the referral link `https://littleweekender.co.uk/subscribe?ref={{ contact.REFERRAL_CODE }}` in that email. The site does not send this message itself.
5. Activity pack and the other rewards: the automations that watch `REFERRAL_COUNT` (1, 3, 5, 10, 25) can stay. They fire when the count changes, which still happens on list addition. If any of them start on DOI confirmed instead of the count, point them at the `REFERRAL_COUNT` attribute.
6. Webhook: keep **contact added to a list** (`listAddition`). `contactUpdated` and `contactCreated` are also accepted. One new contact is credited once.
7. Optional: set `SUBSCRIBE_IP_SALT` in Netlify (Functions). Signup allows 10 posts an hour for one IP hash.

## Still to supply

- A logo, if you want one. `public/favicon.svg` is a placeholder.
- The real weekly JSON, dropped over the seed file if any field in your export differs.
