create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brand_profiles(id) on delete cascade,
  storage_path text not null unique,
  category text not null default 'other',
  description text,
  asset_type text not null default 'original',
  is_active boolean not null default true,
  use_count integer not null default 0,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists media_assets_brand_active_idx on public.media_assets(brand_id, is_active, last_used_at);
alter table public.content_posts add column if not exists media_asset_id uuid references public.media_assets(id) on delete set null;
