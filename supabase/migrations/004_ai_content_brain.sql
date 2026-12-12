-- AI Content Brain v1: brand intelligence, weekly strategy, quality gate and evidence-based learning.
create table if not exists public.brand_dna (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null unique references public.brand_profiles(id) on delete cascade,
  positioning text not null default '',
  audience_segments jsonb not null default '[]'::jsonb,
  voice_rules jsonb not null default '{}'::jsonb,
  verified_claims jsonb not null default '[]'::jsonb,
  prohibited_claims jsonb not null default '[]'::jsonb,
  differentiators jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.content_pillars (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brand_profiles(id) on delete cascade,
  slug text not null, name text not null, description text not null default '',
  target_share numeric not null default 0.2 check (target_share >= 0 and target_share <= 1),
  active boolean not null default true, created_at timestamptz not null default now(),
  unique (brand_id, slug)
);
create table if not exists public.weekly_content_plans (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brand_profiles(id) on delete cascade,
  week_start date not null, plan_json jsonb not null, rationale text not null default '',
  status text not null default 'active' check (status in ('draft','active','archived')),
  created_at timestamptz not null default now(), unique (brand_id, week_start)
);
create table if not exists public.content_evaluations (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references public.content_posts(id) on delete cascade,
  total_score integer not null check (total_score between 0 and 100),
  criteria jsonb not null default '{}'::jsonb, issues jsonb not null default '[]'::jsonb,
  rewrite_applied boolean not null default false, passed boolean not null default false,
  evaluator_model text not null default '', created_at timestamptz not null default now()
);
create table if not exists public.content_learning_insights (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brand_profiles(id) on delete cascade,
  period_start date not null, period_end date not null, insight_type text not null,
  insight text not null, evidence jsonb not null default '{}'::jsonb,
  confidence numeric not null default 0 check (confidence >= 0 and confidence <= 1),
  created_at timestamptz not null default now()
);
alter table public.content_posts
  add column if not exists content_pillar text,
  add column if not exists creative_angle text,
  add column if not exists quality_score integer,
  add column if not exists quality_passed boolean not null default false,
  add column if not exists strategy_notes text;
create index if not exists weekly_content_plans_brand_week_idx on public.weekly_content_plans(brand_id, week_start desc);
create index if not exists content_pillars_brand_active_idx on public.content_pillars(brand_id, active);
create index if not exists content_learning_insights_brand_period_idx on public.content_learning_insights(brand_id, period_end desc);
insert into public.content_pillars (brand_id, slug, name, description, target_share)
select b.id, p.slug, p.name, p.description, p.target_share
from public.brand_profiles b
cross join (values
 ('product_showcase','Món ăn & sản phẩm','Giới thiệu món thật, topping, kết cấu và lựa chọn đang có trong hồ sơ.',0.30),
 ('behind_the_scenes','Hậu trường','Chuẩn bị, làm bánh, đóng gói và công việc thực tế tại quán.',0.20),
 ('occasion','Dịp thưởng thức','Bữa trưa, buổi tối, tụ họp hoặc tình huống ăn uống gần gũi.',0.20),
 ('community','Khách hàng & cộng đồng','Tương tác địa phương, câu chuyện có bằng chứng và nội dung cộng đồng.',0.15),
 ('brand_trust','Thương hiệu & tiện ích','Thông tin quán, cách đặt món, chỉ đường và tiện ích đã xác minh.',0.15)
) as p(slug,name,description,target_share)
where b.slug = 'bau-pizza-quynh-luu' on conflict (brand_id, slug) do nothing;
insert into public.brand_dna (brand_id, positioning, voice_rules, prohibited_claims)
select id, 'Quán pizza địa phương tại Quỳnh Lưu; truyền thông gần gũi, trực quan, trung thực và hữu ích.',
 '{"language":"vi","tone":"gần gũi, tự nhiên, có duyên, không khoa trương","caption_length":"45-90 từ trước thông tin bổ sung","emoji":"vừa phải","cta":"nhẹ nhàng, đúng thông tin đã xác minh"}'::jsonb,
 '["Không tự tạo giá hoặc khuyến mãi","Không bịa nguyên liệu, đánh giá khách hàng, số lượng đơn","Không tự nhận ngon nhất, số 1, rẻ nhất hoặc chứng nhận chưa có"]'::jsonb
from public.brand_profiles where slug = 'bau-pizza-quynh-luu' on conflict (brand_id) do nothing;


-- Ensure the media library exists even on installations where the earlier empty migration ran.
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
alter table public.content_posts
  add column if not exists media_asset_id uuid references public.media_assets(id) on delete set null;
create index if not exists media_assets_brand_active_idx on public.media_assets(brand_id, is_active, last_used_at);

-- Keep one current snapshot per post/metric so repeated syncs do not inflate totals.
delete from public.analytics
where ctid in (
  select ctid from (
    select ctid, row_number() over (
      partition by post_id, metric_name order by captured_at desc, ctid desc
    ) as row_num
    from public.analytics
  ) ranked where row_num > 1
);
create unique index if not exists analytics_post_metric_unique
  on public.analytics(post_id, metric_name);
