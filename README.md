# Auto Content Studio — Bầu Pizza Quỳnh Lưu

MVP scaffold: generate two daily Facebook Page posts, store them in Supabase, and publish through Meta Graph API.

## Architecture
- Next.js App Router: dashboard/API surface
- Supabase Postgres: brand config, content queue, publish logs
- OpenAI API: Vietnamese post copy + image prompt
- OpenAI image generation: optional image asset generation (wire an image-capable API workflow)
- Meta Graph API: Page photo publishing
- Cron: call protected `/api/cron/generate` and `/api/cron/publish`

## Safety / launch gates
1. Do not put Meta tokens in browser code. Store `META_PAGE_ACCESS_TOKEN` as a server secret.
2. Obtain a Page access token for a person who has the Page `CREATE_CONTENT` task and grant `pages_manage_posts`, `pages_read_engagement`, `pages_show_list` as applicable. App review / business verification may be required depending on app mode and users.
3. Initially keep `AUTO_PUBLISH=false`. The generator can fill the queue, but publishing stays paused. Test image and copy quality, publish one test post, then set true only after checking factual details, image rights, prices, address, phone, opening hours and offers.
4. AI must never invent prices, promotions, delivery coverage, address, phone or opening hours. Add verified facts in `BRAND_FACTS`.
5. Implement rate limits, retries, idempotency and monitoring before production.

## Setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Create a Supabase project and run `supabase/migrations/001_init.sql` in its SQL editor.

Set these environment variables in local development and deployment:
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server only)
- `OPENAI_API_KEY`
- `OPENAI_MODEL` (e.g. a currently available text model)
- `META_GRAPH_VERSION` (set to the version enabled for your Meta app; docs currently show v27.0)
- `META_PAGE_ID`
- `META_PAGE_ACCESS_TOKEN`
- `CRON_SECRET`
- `AUTO_PUBLISH=false`
- `BRAND_FACTS` (verified business facts; JSON string)

## Schedule
Timezone: `Asia/Ho_Chi_Minh`. Suggested posting times: 10:30 and 17:30 local time. Configure your hosting cron to call:
- `POST /api/cron/generate` twice daily with `Authorization: Bearer $CRON_SECRET`
- `POST /api/cron/publish` every 5–10 minutes with the same header

Example Vercel cron is in `vercel.json`; note Vercel cron timezone behavior may be UTC depending on plan/configuration. Prefer a scheduler that explicitly supports `Asia/Ho_Chi_Minh`, or convert 10:30/17:30 ICT to 03:30/10:30 UTC.

## API
- `POST /api/cron/generate`: creates the next due slots, generates copy and image, uploads image to the public `post-images` bucket, and queues the post idempotently.
- `POST /api/cron/publish`: publishes due queued posts only when `AUTO_PUBLISH=true`.

## Publishing
The MVP generates one image + caption and publishes them via `POST /{page-id}/photos` using a publicly reachable image URL. Image storage uses a public Supabase Storage bucket so Meta can fetch the image URL. Do not expose private bucket URLs or tokens.

## Next implementation steps
1. Add authenticated dashboard login (Supabase Auth) and RLS policies.
2. Add real image generation + upload to Supabase Storage.
3. Add preview/edit/approve screen and pause switch.
4. Add token health check and Page identity check.
5. Add retry backoff, dead-letter status and notifications.
6. Add Meta insights ingestion after publish permissions are confirmed.
