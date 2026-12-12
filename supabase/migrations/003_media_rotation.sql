-- Bổ sung lịch sử xoay vòng ảnh cho thư viện media_assets
alter table public.media_assets
  add column if not exists last_used_at timestamptz;

alter table public.media_assets
  add column if not exists use_count integer not null default 0;
