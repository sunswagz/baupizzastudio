create extension if not exists pgcrypto;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', true, 10485760, array['image/png','image/jpeg'])
on conflict (id) do nothing;

create table if not exists public.brand_profiles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  page_name text not null,
  category text not null,
  timezone text not null default 'Asia/Ho_Chi_Minh',
  posting_times time[] not null default array['10:30'::time,'17:30'::time],
  brand_facts jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.content_posts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brand_profiles(id) on delete cascade,
  slot_key text not null,
  scheduled_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','queued','publishing','published','failed','skipped')),
  topic text not null,
  caption text not null,
  image_prompt text,
  image_url text,
  meta_post_id text,
  error_message text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  unique (brand_id, slot_key)
);

create index if not exists content_posts_due_idx on public.content_posts(status, scheduled_at);
create index if not exists content_posts_brand_created_idx on public.content_posts(brand_id, created_at desc);

create table if not exists public.analytics (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.content_posts(id) on delete cascade,
  metric_name text not null,
  metric_value numeric,
  captured_at timestamptz not null default now()
);

create table if not exists public.publish_logs (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.content_posts(id) on delete cascade,
  action text not null,
  success boolean not null,
  response jsonb,
  created_at timestamptz not null default now()
);

insert into public.brand_profiles (slug,page_name,category,brand_facts)
values ('bau-pizza-quynh-luu','Bầu Pizza Quỳnh Lưu','Quán ăn / Nhà hàng / Pizza',
'{"page_name":"Bầu Pizza Quỳnh Lưu","verified_address":"","verified_phone":"","verified_hours":"","verified_menu_items":[],"verified_prices":[],"verified_promotions":[],"delivery_info":""}'::jsonb)
on conflict (slug) do nothing;

-- MVP uses service-role access from server only. Add Auth + RLS before exposing a dashboard.
