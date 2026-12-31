# glyn.dev

Personal brand site: portfolio, blog, and research hub. Fully
data-driven — content lives in Supabase and updates go live **without a
redeploy**.

**Stack:** Next.js 16 (App Router, RSC) · Tailwind CSS v4 · shadcn/ui ·
Supabase (Postgres + Auth + Storage) · Vercel

## Architecture at a glance

- **Data-driven everything** — bio, social links, SEO, projects, posts, and
  research papers live in Postgres (`site_settings` is a key–value jsonb
  table). Public reads go through `lib/data/*` wrapped in `unstable_cache`
  with cache tags.
- **No-redeploy updates** — admin server actions call `updateTag()`
  (read-your-own-writes). Edits made directly in Supabase Studio propagate
  via the `revalidate_site` database trigger (pg_net) → `POST /api/revalidate`
  (secured by `x-revalidate-secret`). The **Refresh site** button in the admin
  header expires everything at once. Time-based ISR (1h) is the safety net.
- **Secure PDF downloads** — research PDFs sit in a **private** bucket.
  `GET /api/download/[slug]` verifies the paper is published, logs the
  download, and 302s to a 60-second signed URL. Free for everyone; the raw
  storage path grants nothing.
- **Auth** — Supabase Auth with GitHub/Google (PKCE). Sign-in is only needed
  to comment. One admin, `profiles.is_admin`. What each role may do is one
  list, `lib/permissions.ts` ([Who can do what](#who-can-do-what)).
- **API only** — the browser never talks to the database. The anon and
  authenticated roles hold no grants on any table, function or storage
  object (migration `20261201000000_api_only`); Supabase is used from the
  browser for sign-in and for uploading to a one-time signed URL the app
  hands out. The app reads and writes with the service role after its own
  checks, so every public reader filters to published rows itself.
- **Comments** — post-moderation: visible immediately, admin can hide
  (`moderate_comment` RPC), authors can edit/soft-delete. One-level
  threading. The rules live in `lib/comments.ts`; the thread loads from
  `/api/comments/[postId]`. Plain text only (never rendered as MDX).
- **MDX** — posts/papers are MDX with GFM, KaTeX math, shiki code
  highlighting, and custom components (`<Callout>`, `<Figure>`,
  `<PaperCard slug="…" />` to embed a paper inline).
- **Figures** — `datasets` hold generic tables (typed columns, columnar
  payload, immutable versions); `charts` hold a Vega-Lite spec that draws one.
  Both are edited at `/admin/datasets` and `/admin/charts`, so publishing a
  figure needs no redeploy. Articles use `<Chart slug="…" />` and
  `<Table slug="…" />`. See [Figures](#figures) below.
- **Visitor chat** — an AI that answers questions about Glyn's work from the
  published pages, with limits on what it can cost. See
  [The visitor chat](#the-visitor-chat) below.

## Local development

Prereqs: Node 20+, Docker, [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
supabase start        # local Postgres/Auth/Storage (applies migrations + seed)
cp .env.example .env.local   # then paste values printed by `supabase start`
npm install
npm run dev
```

`.env.local` for the local stack:

| var | value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `http://127.0.0.1:54321` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `ANON_KEY` from `supabase start` |
| `SUPABASE_SERVICE_ROLE_KEY` | `SERVICE_ROLE_KEY` from `supabase start` (server-only) |
| `REVALIDATE_SECRET` | any strong random string |
| `REVALIDATE_DB_SECRET` | optional second secret the database trigger sends (see Revalidation trigger) |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` |

Useful commands:

```bash
supabase db reset                                  # re-apply migrations + seed
supabase gen types typescript --local > types/database.ts
npm run build && npm run start                     # production behavior locally
```

### Bootstrap yourself as admin

Sign in once (creates your `profiles` row via trigger), then in the SQL
editor:

```sql
update profiles set is_admin = true where id = (
  select id from auth.users where email = 'you@example.com'
);
```

`/admin` then unlocks: posts (MDX editor + preview), projects, research
(PDF upload), comment moderation, and site settings.

### OAuth locally (optional)

Comments require GitHub/Google sign-in. For local testing you can create a
password user instead (Studio → Authentication), or enable providers in
`supabase/config.toml` (`[auth.external.github]`, env-referenced secrets)
with a GitHub OAuth app pointing at
`http://127.0.0.1:54321/auth/v1/callback`.

## Figures

Data and presentation are separate rows:

- **`datasets`** — a generic table: typed columns plus a columnar payload.
  Every import appends an immutable `dataset_versions` row with a checksum, so
  re-importing unchanged data is a no-op and any older version can be served
  again. Import accepts CSV, TSV, JSON rows, JSON columns and NDJSON.
- **`charts`** — a Vega-Lite v6 spec, stored raw, plus `bindings` mapping the
  dataset names the spec refers to (`{"main": {"slug": "…"}}`).

In an article:

```mdx
<Chart slug="pairs-equity" caption="Overrides the stored caption." />
<Table slug="pairs-liquidity-ladder" columns={["rank_bucket", "gross_pnl"]} />
```

Figures render to SVG **on the server** at two widths, and CSS picks one, so
there is something to look at before hydration, with JavaScript off, and on
paper. When a figure nears the viewport, `VegaView` loads the Vega runtime
(its own chunk, ~167KB gzipped) and swaps in a live view — that is where
tooltips and parameter redraws come from. None of that interactivity is
hand-written.

Colours are CSS custom properties passed through to the SVG, which is why the
theme toggle needs no JavaScript. Two constraints follow, both enforced by
tests in `tests/unit/chart-render.test.ts`:

- **Categorical colour only.** A continuous colour scale runs its range
  through d3-color, which cannot parse `var(--brand)` and emits
  `rgb(NaN,NaN,NaN)`. `assertRenderableSpec` rejects that on save.
- **Layout must not depend on text metrics.** Headless Vega has no canvas and
  estimates text width at `0.8 * length * fontSize`, which is roughly 50% too
  wide for these labels. `lib/charts/render.ts` sets `autosize: none` with
  explicit padding and ticks so the emitted SVG is a pure function of the spec
  and the data — which also makes the server and browser renders identical, so
  the handover is invisible. Do not install the native `canvas` package to
  "fix" the metrics.

An interactive figure is a spec with `params`. The control itself stays in
React (a native range input the site styles and the tests pin) and writes to
the named signal on the live view; Vega re-evaluates the spec's own transforms
to redraw. `usermeta.control` describes the control and the columns the
read-out recomputes from — those numbers appear in prose beside the figure, so
they use the formatters in `lib/chart.ts`.

`supabase/seeds/figures.sql` is the initial load for a fresh database (applied
by `supabase db reset` after `seed.sql`). After that, figures are edited at
`/admin`, so the database moves ahead of that file.

## The visitor chat

The green button on every public page opens a window that answers questions
about Glyn's work, as Glyn: in the first person and the way he writes
(`lib/chat/prompt.ts`). The window says it is an AI, and it says so again when
asked. `/admin/settings?tab=chat` says who it is open to (nobody,
only the admin, everyone), which model answers, and every limit below. Closing
it there works from the next question.

The home page has a box for it (`ask-box.tsx`) where the graph is without the
chat, and the window opens out of that: with one of its questions, or, from a
press anywhere else on it, ready to write in and with a phone's keyboard up. As
the box scrolls away its green square breaks up into pixels, and the button
fills in from pixels in the corner (`dock.ts`).

**What it can see.** Only `lib/chat/library.ts`: published records, projects,
posts, papers and the About page, read with the same readers the pages use,
and the READMEs of public repositories (below). It has four lookups, `search`,
`read`, `files` and `open`, and nothing that writes. The model never writes a
link or a card: it names a record's id on a line of its own
(`::entry experience/jonz`), `lib/chat/pieces.ts` drops any it hasn't looked
at, and the window draws the card from published data.

**When it doesn't know.** It is told to say only what it can point at a line
for. When the site doesn't have the answer it writes `::unknown <what>`, and
the site says the rest, always in the same words (`unsure` in
`lib/chat/words.ts`), with how to reach Glyn. Numbers aren't left to its word:
`lib/chat/figures.ts` lists every number in the index and in what it looked
up, and a sentence with any other is left out of the answer, even when the
number was in the question. That catches a number that is nowhere on the site,
and not one that belongs to something else.

**Public code.** Once an hour Vercel calls `/api/check-github` (`schedules` in
`vercel.json`), which copies the README, the list of files and the latest
commits of each public repository of the accounts in the chat's settings, and
of any a published page links to, into `github_repos` (`lib/github-sync.ts`).
Only commits written from those accounts are kept. The page
`github/latest-commits` puts the newest together, for "what have you been
coding lately?". `files` searches that
list and `open` fetches one file from GitHub at the commit it was copied at,
so a path that isn't on the list leads nowhere. `::code` quotes up to 16 lines
of an opened file, taken from the file and not from the model.

- GitHub is asked without signing in, so it can't name a private repository.
  One that is made private or deleted goes at the next check.
- Lists leave out lockfiles, generated and vendored files, anything that isn't
  text, and names that look like secrets.
- Phone numbers, keys and passwords in a README, a commit or a file are hidden before the
  AI reads them, and on the card that shows the lines (`lib/chat/hide.ts`).
- That is 60 requests an hour: one for each account and two for each
  repository that changed. When they run out, the next check goes on from
  there, and `/admin/settings?tab=chat` says so.
- The same page has a switch for each repository, and "Check GitHub now".

**What stops someone running up the bill.** In order, before the AI is called:

| Check | Where | Default |
| --- | --- | --- |
| Size of the request, and it comes from this site | `app/api/chat/route.ts` | 10 kB |
| Whether the chat is open | settings | only the admin |
| Length of the question | settings | 500 characters |
| Questions in one conversation, from one visitor a day, from everyone a day | `ask_chat` in Postgres | 15, 20, 100 |
| Questions a minute from one visitor | `ask_chat` in Postgres | 10 |
| Dollars a day, and in 30 days | `ask_chat` in Postgres | 2, 20 |
| Captcha nobody sees, on every question | Vercel BotID with Deep Analysis, `passesCaptcha` | on, in production |
| Answers a day for people it takes for a bot: from one visitor, in all, in dollars | `answer_doubted` in Postgres | 10, 25, 0.50 |

One answer gets 5 lookups, 60,000 tokens to read and 2,000 to write. Its most
expensive outcome is held back from the day's money before it starts and
swapped for the real cost after. Any check that can't run is a refusal. A
budget on the AI Gateway is a second lock on the same door.

The captcha comes last because each look costs $0.001. A question it stops
stays on that address's count and off the site's, so a bot can neither run up
that bill nor use up everyone else's questions. `lib/chat/captcha.ts` sets how
closely it looks, whatever Vercel's dashboard says.

It is sometimes wrong about people at work: a company's security proxy hides
what it looks at. So a few of the questions it doubts are answered each day,
marked `doubted` in the list, and only the ones past that are refused.

**What was asked.** `/admin/analytics/questions` lists every question with its
answer and where it came from, next to the visits. `chat_questions` keeps them
for a year, and the chat's window says that questions are saved.

- `ask_chat` writes down what a page view does (`visitorOf` in
  `lib/visits.ts`): country, kind of device, and the id that visitor's page
  views have that day. It looks the site or share link that brought them up in
  those page views. Someone who asks not to be tracked is kept without any of
  it, and an address only as a scrambled id that changes every day.
- A question over a limit is kept too, three a day for each visitor and 100 in
  all. It costs nothing and counts towards nothing.
- Glyn's own are marked `mine` and left out of the numbers.
- Visits and questions share one search and one set of filters, kept in the
  address (`lib/visit-filter.ts`). The counting is in `lib/visit-stats.ts`.

**Proof that still opens.** Once a day Vercel calls `/api/check-links`
(`schedules` in `vercel.json`, 09:00 UTC), which opens every outside link that
backs a published record or project (`lib/link-check.ts`). One that fails two
days running stops counting as proof, on the Experience page and in the chat,
until it opens again; `/admin/experience` says which. A site that turns a
script away (403, 429) isn't broken.

**Without a key.** Off Vercel and with no `AI_GATEWAY_API_KEY`, a stand-in
answers from the same lookups for free, which is what the tests use. On Vercel
the gateway signs in by itself.

## Tests

[Vitest](https://vitest.dev) suites under `tests/`, run against the local
Supabase stack:

- `tests/integration/` — the lockdown (no role a browser holds reaches any table, function or bucket) and the comment rules, against the real database
  via `@supabase/supabase-js` (published-vs-draft visibility, comment
  ownership, one-level threading, moderation, soft delete, profile
  self-protection, security-definer counters).
- `tests/e2e/` — drives a production build over HTTP (the global setup boots
  `next start` and uploads a fixture PDF): pages, the MDX pipeline, signed
  research downloads, 404s, robots/sitemap/RSS.

```bash
supabase start                # tests need the local stack + .env.local
npm run test:integration      # lockdown + comment rules (no build required)
npm run build && npm run test:e2e
npm test                      # both suites
npm run test:watch            # watch mode while developing
```

These run in CI on every push and pull request (see below).

## Production deploy

1. **Supabase project** — create one, then:
   ```bash
   supabase link --project-ref <ref>
   supabase db push          # applies migrations (schema, RLS, buckets)
   ```
2. **Auth providers** — dashboard → Authentication → Providers: enable
   GitHub + Google. Provider callback URL is
   `https://<ref>.supabase.co/auth/v1/callback`. Under URL Configuration set
   Site URL to `https://glyn.dev` and add
   `https://glyn.dev/auth/callback` to Redirect URLs.
3. **Vercel** — import the repo, set the five env vars (production values;
   `NEXT_PUBLIC_SITE_URL=https://glyn.dev`).
4. **Revalidation trigger** — the `revalidate_site` trigger (migration
   `20261129190000_revalidate_on_change.sql`) is installed on every content
   table and reads its target from Vault. Set a Vercel env var
   `REVALIDATE_DB_SECRET` (any strong random string) and store the same
   values in Supabase:
   `select vault.create_secret('https://glyn.dev/api/revalidate', 'site_revalidate_url');`
   `select vault.create_secret('<REVALIDATE_DB_SECRET>', 'site_revalidate_secret');`
   (Only needed for edits made directly in Studio — the admin UI revalidates
   inline.)
5. **Domain** — add `glyn.dev` in Vercel.
6. **Admin** — sign in once on production, run the bootstrap SQL above.

## Continuous integration (GitHub Actions)

GitHub Actions (`.github/workflows/ci.yml`) owns testing, database
migrations and the production deploy, in three jobs that run in order:

- **verify** (every PR + push) — spins up a throwaway Supabase inside the
  runner, applies migrations + seed, then runs lint, typecheck, the Vitest
  integration suite (`tests/integration` — lockdown and comment rules), `next build`, and the
  Vitest e2e suite (`tests/e2e` — pages, MDX, downloads, SEO). A broken
  migration or a grant regression fails here, before merge.
- **migrate** (push to `main` only) — `supabase db push` to the production
  project. Additive, tracked, transactional; it **never** resets or seeds
  prod. Logs `migration list` + `db push --dry-run` before applying.
- **deploy** (push to `main` only, after **migrate**) — calls a Vercel deploy
  hook, so production builds only once its migrations are applied. Vercel's
  own deploy-on-push is off for `main` (`vercel.json`), because it started
  building the moment a PR merged and could prerender against the old schema.

`db reset` (destructive) only ever runs against the disposable runner
database in **verify** — it has no production credentials and cannot reach the
live project. Production only receives additive `db push` migrations, so
existing data is never wiped.

`migrate` **skips cleanly until its secrets exist**, so your first push is
green. Add these repo secrets to enable automatic migrations:

| secret | where to get it |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | supabase.com → Account → Access Tokens |
| `SUPABASE_PROJECT_REF` | the `xxxx` in `xxxx.supabase.co` |
| `SUPABASE_DB_PASSWORD` | the DB password set when creating the project |
| `VERCEL_DEPLOY_HOOK_URL` | Vercel → Project → Settings → Git → Deploy Hooks, branch `main` |

```bash
gh secret set SUPABASE_ACCESS_TOKEN
gh secret set SUPABASE_PROJECT_REF
gh secret set SUPABASE_DB_PASSWORD
gh secret set VERCEL_DEPLOY_HOOK_URL
```

Unlike the Supabase secrets, `VERCEL_DEPLOY_HOOK_URL` is required: without it
the **deploy** job fails, since nothing else deploys `main`.

### Vercel setup

- Set the five runtime env vars (Supabase URL/keys, `REVALIDATE_SECRET`,
  `NEXT_PUBLIC_SITE_URL`) in the Vercel project → Settings → Environment
  Variables, **Production** scope. Vercel's build reads Supabase at build
  time, so a missing var fails the build.
- **Deploy production only (no PR previews):** Vercel → Settings → Build and
  Deployment (or → Git) → **Ignored Build Step** →
  `if [ "$VERCEL_GIT_COMMIT_REF" = "main" ]; then exit 1; else exit 0; fi`
  (exit 1 = build, exit 0 = skip → only `main` builds).
- Production deploys come from CI's **deploy** job (a deploy hook), after
  migrations. `vercel.json` turns off Vercel's automatic deploys for `main`.
  After changing project settings/env vars, **redeploy** so the live
  deployment picks them up.

## Who can do what

One list, `lib/permissions.ts`, says what each kind of visitor may do. Every operation names the permission it needs, and every page, server action, route and connector tool asks `can()`. Adding a permission doesn't compile until every role has an answer, and `tests/unit/permissions.test.ts` runs every operation as every role and checks this table is the same list.

| Permission | visitor | reader | chat | connector | admin | What it lets someone do |
| --- | :-: | :-: | :-: | :-: | :-: | --- |
| `site:read` | ✓ | ✓ | ✓ | ✓ | ✓ | Read what is published: posts, projects, papers, experience, charts, the About page |
| `comments:read` | ✓ | ✓ |  | ✓ | ✓ | Read the comments under a post |
| `comments:write_own` |  | ✓ |  |  | ✓ | Post a comment, and edit or delete your own |
| `admin:read` |  |  |  | ✓ | ✓ | See the admin: drafts, hidden comments, media, settings and visitor numbers |
| `posts:write` |  |  |  | ✓ | ✓ | Write, publish and delete posts |
| `projects:write` |  |  |  | ✓ | ✓ | Write, publish and delete projects |
| `papers:write` |  |  |  | ✓ | ✓ | Write, publish and delete papers, and upload their PDFs |
| `experience:write` |  |  |  | ✓ | ✓ | Write, publish and delete experience records and their kinds |
| `charts:write` |  |  |  | ✓ | ✓ | Change and delete charts and the datasets behind them |
| `tags:write` |  |  |  | ✓ | ✓ | Change, merge and delete technology logos |
| `media:write` |  |  |  | ✓ | ✓ | Upload and delete images and files |
| `comments:write` |  |  |  | ✓ | ✓ | Hide, show and delete anyone's comment |
| `share_links:write` |  |  |  | ✓ | ✓ | Make and delete share links |
| `settings:write` |  |  |  | ✓ | ✓ | Change the profile, links, About page and search details, and refresh the site |
| `approvals:write` |  |  |  |  | ✓ | Let an app in, and approve the deletes it asks for |

- **visitor**: anyone, not signed in. **reader**: signed in, to comment. **admin**: Glyn, on glyn.dev.
- **chat**: the AI visitors ask questions ([The visitor chat](#the-visitor-chat)). It reads what is published and changes nothing, whoever is asking it. Its reads are `lib/chat`, built on the readers the public pages use and kept apart from the admin's operations; `tests/integration/chat.test.ts` plants drafts and fails if it can find one.
- **connector**: Claude, or another app, at `/mcp`. It acts for the admin, so only the admin can connect one, but a delete waits until the admin approves it on glyn.dev.

The database keeps no copy, because it gives a browser nothing at all (API only, above): the app is the only way in.

## Admin operations and the MCP

Every admin change is a named operation in `lib/ops/` (`save_post`, `upload_media`, `delete_chart`…): its input schema, one plain sentence on what it does, whether it reads, writes or deletes, and one handler. The admin pages' server actions (`lib/actions/*`) and the admin MCP both run them, so they can't drift apart.

`/mcp` serves one MCP tool per operation, for Claude (Settings → Connectors → Add custom connector → `https://glyn.dev/mcp`). Sign-in is Supabase Auth's OAuth 2.1 server with the consent page at `/oauth/consent`; only the admin account gets in. A delete through MCP waits until it's approved at `/approve/<id>` (URL elicitation, rows in `mcp_approvals`). An app's token can't reach the Data API or Storage on its own (no session can, see API only above), so `/mcp` checks the token and then acts with the service role.

Optional lock: set `MCP_CLIENT_IDS` (comma-separated OAuth client ids, e.g. Claude's once it has registered) and the consent page and `/mcp` let in only those apps, so a look-alike app can't be allowed even from a phishing link. Unset, any registered app may ask, and only the admin can allow it.

Apps register through glyn.dev, not Supabase: `/.well-known/oauth-authorization-server` names Supabase's sign-in and token endpoints with registration at `/oauth/register` (`lib/mcp/oauth.ts`), which only takes apps that send people back to Claude (`claude.ai`/`claude.com` `/api/mcp/auth_callback`) or to a loopback address, reuses an existing entry for the same public app, and adds at most 10 new entries an hour.

Production needs Supabase's OAuth server on once: Authentication → OAuth Server → enable, dynamic client registration **off**, authorization path `/oauth/consent` (the local stack has it in `supabase/config.toml`). The Site URL must be `https://glyn.dev`.

## Project layout

```
app/(site)/          public pages (home, projects, blog, research, experience, about)
app/admin/           gated dashboard (CRUD, uploads, moderation, settings)
app/api/download/    signed-URL PDF downloads (+ logging)
app/api/comments/    a post's comment thread, as the reader may see it
app/api/views/       post view counter
app/api/chat/        the visitor chat, and the records its cards are drawn from
app/api/check-links/, app/api/check-github/  what Vercel calls on a schedule
app/api/revalidate/  cache webhook (Studio edits)
lib/supabase/        server/browser/proxy/service-role clients
lib/data/            cached data layer (unstable_cache + tags)
lib/actions/         server actions (comments, admin CRUD)
components/site/     public UI (cards, comments, MDX components)
components/admin/    editors, uploads, moderation
supabase/            config, migrations, seed
```

## Design system

Zinc dark-first palette with an emerald accent (`--brand`), Geist Sans/Mono,
1px borders over shadows, 150–200ms ease-out transitions. Tokens live in
`app/globals.css` (Tailwind v4 `@theme` + shadcn CSS variables).
