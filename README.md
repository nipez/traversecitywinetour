# Traverse City Wine Tour

Michigan wine country guide — wineries, breweries, cideries, and trip-planning pages for Traverse City, Old Mission Peninsula, and Leelanau Peninsula.

This is a **static site**, recovered from the live Cloudflare Pages direct-upload deployment (`tcwinetours`, production domain [traversecitywinetour.com](https://traversecitywinetour.com)). It was not previously on Git, so the published files are the source of truth.

## Run locally

Static pages only:

```bash
npx serve .
```

Then open the URL `serve` prints (usually http://localhost:3000). Newsletter and lead forms need the Pages Function below.

Venue pages and directory cards can **Add to my day** (`js/my-day.js` → `localStorage`). The floating chip opens `/plan-your-day`, which also still accepts `?stops=` share links. Planner actions: share/copy link, print, and **Get a quote for this itinerary** (existing `tour` lead + `itinerary` / `itinerary_stops` / `planner_url` payload fields — no D1 migration).

Lead capture (newsletter, lodging “Get listed”, bachelorette planning kit, tour quotes, plan-your-day “Email me this plan” itinerary saves, `/events` “Submit your event”, and `/gift-a-wine-tour` gift inquiries):

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

`wrangler pages dev` serves the site and `/api/leads`. Open the printed URL, then review submissions at `/admin/leads` with the token from `.dev.vars`. `/admin` and `/admin/` redirect to `/admin/leads`.

The production D1 database is `tcwinetour-leads`. After connecting this repo to the `tcwinetours` Pages project, bind that database as `DB` and set:

```bash
npx wrangler pages secret put ADMIN_TOKEN
npx wrangler pages secret put RESEND_API_KEY
npx wrangler pages secret put DIGEST_TOKEN
```

Also set (Pages dashboard env vars, or secrets if you prefer) — **production and preview**:

| Variable | Required | Purpose |
|---|---|---|
| `ADMIN_TOKEN` | yes | Bearer token for `/admin/leads` and `/api/admin/leads` |
| `DIGEST_TOKEN` | no | Bearer token for `POST /api/admin/digest` (falls back to `ADMIN_TOKEN` if unset) |
| `RESEND_API_KEY` | yes (for email) | Resend API key from Nick's **personal** Resend account (not another business's account) — operator notify, submitter confirmation, partner routing, and daily digest |
| `LEADS_FROM_EMAIL` | no | Resend From (default `Traverse City Wine Tour <hello@traversecitywinetour.com>`). Domain must be verified in Resend. |
| `LEADS_REPLY_TO` | no | Reply-To on customer confirmations (default `nick@solutionstud.io`) |
| `LEAD_ALERT_TO` | no | Operator / digest inbox (default `nick@solutionstud.io`). Owner alerts also set Reply-To to the lead's email when valid. |
| `PUBLIC_SITE_URL` | no | Canonical site used in confirmation/digest/admin links (default `https://traversecitywinetour.com`) |
| `NOTIFY_WEBHOOK_URL` | no | Optional POST webhook fallback if email is unavailable |

Legacy aliases still work if already set in Pages: `NOTIFY_FROM_EMAIL` → `LEADS_FROM_EMAIL`, `NOTIFY_EMAIL` → `LEAD_ALERT_TO` / `LEADS_REPLY_TO`. Prefer the new names going forward.

### Resend + DNS (one-time, Nick)

Lead email must use Nick's personal Resend account and a verified `@traversecitywinetour.com` sender — not another business domain. Steps:

1. In [Resend](https://resend.com) (personal account), create an API key and set it as the Pages secret `RESEND_API_KEY` (production **and** preview).
2. Add and verify the domain `traversecitywinetour.com` in Resend → Domains.
3. In Cloudflare DNS for `traversecitywinetour.com`, add the SPF / DKIM / (optional) DMARC records Resend shows.
4. Set Pages env vars (production + preview), e.g.:
   - `LEADS_FROM_EMAIL=Traverse City Wine Tour <hello@traversecitywinetour.com>`
   - `LEADS_REPLY_TO=nick@solutionstud.io`
   - `LEAD_ALERT_TO=nick@solutionstud.io`
5. Confirm `/admin/leads` → **Email setup** shows Resend configured and the expected From / Reply-To. Submit a test tour lead; if Resend rejects (unverified domain), the lead still saves and `notify_status` / `confirm_status` record the failure.

### Daily new-lead digest

Pages Functions have no cron, so `.github/workflows/lead-digest.yml` POSTs `/api/admin/digest` daily at **13:00 UTC** (~8:00 AM America/Detroit in EST). The endpoint emails `LEAD_ALERT_TO` (or legacy `NOTIFY_EMAIL`) a list of every lead still in status `new` (or sends nothing when the list is empty). Use `?dry_run=1` to build the digest without sending; the HTTP JSON response is count-only plus basic delivery flags (no customer PII or rendered email body). The Actions workflow logs only HTTP status, lead count, and boolean delivery flags.

GitHub repo secrets for the workflow:

| Secret | Value |
|---|---|
| `DIGEST_URL` | `https://traversecitywinetour.com` |
| `DIGEST_TOKEN` | Same value as the Pages `DIGEST_TOKEN` (or `ADMIN_TOKEN` if you did not set a dedicated digest token) |

Apply D1 migrations after deploy (or whenever a new file lands under `migrations/`). Production has no `d1_migrations` table (older files were applied with `wrangler d1 execute --file`), so apply each new SQL file individually:

```bash
npx wrangler d1 execute tcwinetour-leads --remote --file=migrations/0004_lead_confirmation_status.sql
```

`0002` adds `notified_at` / `notify_status`. `0003` adds pipeline indexes plus `updated_at` for the `/admin/leads` workflow (`status` / `notes` already exist from `0001`). `0004` adds `confirmed_at` / `confirm_status` for submitter confirmation email tracking. `0005` adds `partners` + `lead_deliveries` for Preferred / pilot lead routing (tables start empty; new partners default paused).

Operator notify and submitter confirmation are best-effort: a failed or missing Resend key never blocks a successful form submission. Honeypot hits and newsletter `already_subscribed` responses do **not** send mail. Confirmation status (`sent` / `skipped` / `failed`) is visible on `/admin/leads`.
## Layout

- `index.html` — homepage
- `wineries/` — 37 winery pages (plus index)
- `breweries/` — 16 brewery pages (plus index)
- `cideries/` — 7 cidery pages (plus index)
- `journal/` — 12 wine-country guides (plus index)
- `wine-tours.html`, `plan-your-day.html`, `journal/winter-wine-trail.html` (winter open hours + date picker), `valentines-wine-tour.html`, `winter-date-night-wine-tour.html`, `gift-a-wine-tour.html`, `winery-map.html` — key planning pages
- `logo.svg`, hero/placeholder JPEGs
- `data-wineries.json`, `data-breweries.json`, `data-cideries.json` — listing data
- `data-events.json` — dated wine-country events for `/events` (source URLs required)
- `scripts/build_events.py` — rebuilds `events.html` from `data-events.json`
- `generate.py` — static site generator (inline CSS, sized SVGs) that originally built the HTML from winery JSON
- `sitemap.xml`, `sitemap.html`
- `privacy.html` — privacy policy for form submissions
- `js/leads.js` — shared form client (newsletter, tour quotes, itinerary)
- `js/tour-cost-ranges.js` — editable planning dollar bands for the group cost estimator
- `js/tour-cost-estimator.js` — “What will our wine tour cost?” UI (mounts on `[data-cost-estimator]`)
- `functions/api/leads.js` — Pages Function that writes leads to D1, best-effort emails Nick, and confirms to the submitter
- `functions/api/admin/digest.js` — token-gated daily digest of leads still marked `new` (called by GitHub Actions)
- `functions/_shared/email-config.js` — shared From / Reply-To / alert-to defaults + non-secret admin email-setup status
- `functions/_shared/notify.js` — Resend + optional webhook operator notify (Reply-To = lead email when valid)
- `functions/_shared/confirm.js` — Resend submitter confirmation (type-specific copy; Reply-To = `LEADS_REPLY_TO`)
- `admin/leads.html` — token-gated lead pipeline + Preferred Lead Partner management (email setup status, status/notes, confirmation status, partner deliveries, partner create/edit/pause, monthly delivery metrics, filters, detail, CSV; not in the sitemap)
- `functions/api/admin/partners.js` — token-gated partner summary + create/update (`GET` / `POST` / `PATCH`)

### Cost estimator

Embedded on `/wine-tours`, `/bachelorette`, and selected journal posts (first-timers tasting fees, tipping, group tour guide). Visitors set group size, hours, winery stops, peninsula, and transport; the widget shows transport + tasting + tip ranges and a **Get an exact quote** CTA that submits a normal `tour` lead with estimator fields attached (visible in `/admin/leads`). Edit ranges in `js/tour-cost-ranges.js` only — no D1 migration or new env vars.

## generate.py

`generate.py` is a Python static site generator (v2) that reads winery/article JSON and writes HTML pages with fully inlined CSS. Paths inside it still point at the original `/home/claude/site/...` machine; update those before re-running it.

## Cloudflare Pages

- **Project name:** `tcwinetours`
- **Production domain:** https://traversecitywinetour.com
- **Pages.dev:** https://tcwinetours.pages.dev

Direct Upload originally (not Git-connected). Re-deploy from this repo after connecting the project to GitHub if you want Git-based deploys.

## IndexNow

Search engines are notified of new/updated pages via [IndexNow](https://www.indexnow.org/). The key file lives at the site root as `<key>.txt` (served as a static asset by Cloudflare Pages). On every push to `main`, `.github/workflows/indexnow.yml` waits for production to serve the new commit, maps changed `.html` paths to extensionless canonical URLs (journal posts included), and POSTs them to `https://api.indexnow.org/indexnow` (batches capped at 10,000). Use **Actions → IndexNow → Run workflow** with mode `all` to submit every URL in `sitemap.xml` once. The job always exits successfully so a notify failure never blocks deploy.

## Search Console & Google Business Profile

These steps cannot be completed from the repo. After a production deploy:

1. In [Google Search Console](https://search.google.com/search-console), verify `https://traversecitywinetour.com` if it is not already.
2. Submit `https://traversecitywinetour.com/sitemap.xml`.
3. Inspect `/wineries/45-north` and confirm it 301s to `/wineries/forty-five-north`.
4. Request indexing for `/events`, `/wine-tours`, `/where-to-stay`, and `/cideries/tandem-ciders` after the content SEO pass ships.
5. In Google Business Profile, keep the public site URL as `https://traversecitywinetour.com` (or the specific landing page you want to rank) and make sure hours/address match the homepage.
6. Do not submit placeholder `#` links or “Coming Soon” pages as the primary listing URL.
