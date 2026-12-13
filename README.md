# Bầu Pizza Auto Content Studio

Desktop-first content operations for Bầu Pizza Quỳnh Lưu, built with Next.js, Electron, Supabase, OpenAI and Meta Graph API.

## AI Content Brain

The application includes three connected intelligence layers:

1. **Content Intelligence** — brand DNA, verified business facts, five editorial pillars, recent-post memory and a 14-slot weekly plan (10:30 and 17:30, Asia/Ho_Chi_Minh).
2. **One-pass writing + deterministic quality gate** — the model receives brand DNA, verified facts, the selected real image, the weekly strategy and recent posts, then writes a complete caption in one OpenAI call. The application uses code-only checks for length, format, placeholder text, hashtags and similarity; it does not make a second AI call to critique or rewrite.
3. **Learning Brain** — syncs real Facebook reactions, comments and shares for published posts. It does not invent performance data and does not make claims until at least five posts and real engagement snapshots exist. Evidence-based insights feed into the next weekly plan.

The AI uses the model configured in `OPENAI_MODEL`; the default is `gpt-6.2-sol`. The model name must be available to the API key on the account.

## Data and security

- Supabase stores brand profile, brand DNA, media library, weekly plans, content queue, quality evaluations, performance snapshots and publish logs.
- Keep `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `META_PAGE_ACCESS_TOKEN` and `CRON_SECRET` server-side only.
- Desktop configuration is stored in the current Windows user's application-data folder. Never commit `.env.local`.
- Automatic publishing remains controlled by `AUTO_PUBLISH=false` until the owner has verified the content, Page identity and token.

## Setup

1. Install dependencies with `npm ci`.
2. Create `.env.local` from `.env.example`.
3. Run the Supabase SQL migrations in order: `001_init.sql`, `002_media_assets.sql`, `003_media_rotation.sql`, then `004_ai_content_brain.sql`.
4. Run `npm run typecheck` and `npm run build`.
5. Run `npm run dev` for development or `npm run desktop:dist` to package Windows Desktop.

## Desktop scheduler

The Electron desktop process starts the local Next.js server and local scheduler. The app must remain running for local scheduled generation and publishing. The scheduler uses Vietnam time and checks publishing once per minute. Posting slots are 10:30 and 17:30.

## Meta requirements

Publishing needs a Page access token and the Page task/permissions required by Meta for publishing. Performance sync reads post reactions, comments and shares and may require `pages_read_engagement` and the Page's relevant analysis task. If Meta denies access, the app displays the API error and Learning Brain does not fabricate substitute values.

## AI Brain screens and endpoints

- `/brain` — brand DNA, content pillars, weekly plan, quality scores and learning status.
- `POST /api/brain/weekly-plan` — create a 7-day, 14-slot plan.
- `POST /api/brain/sync-performance` — sync actual post engagement counters.
- `GET /api/brain/overview` — current Brain state and evidence summary.

## Publishing guardrails

- Posts that fail the AI quality gate stay as drafts and are excluded from automatic publishing.
- Manual publishing is also blocked until the post passes the quality gate.
- Prices, promotions, menu items, delivery terms, phone, address and opening hours must come from verified brand facts.
- Learning insights are observations, not causal proof; small samples must not be treated as certainty.
