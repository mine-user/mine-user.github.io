-- 自建统计服务的数据层：Supabase Postgres
--
-- 口径对齐 Umami：站点（site）→ 会话（session）→ 事件（event）。
-- 三层职责分清楚，后面接报表才不会互相污染：
--   写入  ：只走 Edge Function（service_role，绕过 RLS）；
--   读取  ：看板登录（Supabase Auth）后直查，RLS 限定只有管理员能看到；
--   聚合  ：写成 SQL 函数并只授权给 service_role，避免把 GROUP BY 拼在应用层。

create extension if not exists pgcrypto;

-- 站点。单站点模式下只有一行，但保留表结构：以后加第二个站不用改表。
create table if not exists public.analytics_site (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  domain     text not null unique,
  created_at timestamptz not null default now()
);

-- 管理员名单。RLS 策略据此判断「你是不是能看数据的人」。
-- 本表不开放任何策略，只能在控制台 / SQL 里维护。
create table if not exists public.analytics_admin (
  user_id    uuid primary key,
  created_at timestamptz not null default now()
);

-- 一次会话 = 前端判定的一段连续访问（30 分钟无操作即新会话）。
-- 会话边界由前端决定，服务端只做幂等 upsert，不做推断。
create table if not exists public.analytics_session (
  id         uuid primary key,
  site_id    uuid not null references public.analytics_site (id) on delete cascade,
  browser    text,
  os         text,
  device     text check (device is null or device in ('desktop', 'mobile', 'tablet', 'tv', 'bot', 'other')),
  screen     text,
  language   text,
  country    text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_session_site_created
  on public.analytics_session (site_id, created_at);

-- event_type：1 = pageview，2 = 自定义事件。
-- 只存 path 与 query 而不存整条 URL：路径维度要能直接 group by，带域名会让同一页碎成多行。
create table if not exists public.analytics_event (
  id             bigint generated always as identity primary key,
  site_id        uuid not null references public.analytics_site (id) on delete cascade,
  session_id     uuid not null,
  created_at     timestamptz not null default now(),
  url_path       text not null,
  url_query      text,
  referrer_domain text,
  page_title     text,
  hostname       text,
  event_type     smallint not null default 1 check (event_type in (1, 2)),
  event_name     text,
  utm_source     text,
  utm_medium     text,
  utm_campaign   text
);

create index if not exists idx_event_site_created
  on public.analytics_event (site_id, created_at);
create index if not exists idx_event_site_type_created
  on public.analytics_event (site_id, event_type, created_at);
create index if not exists idx_event_session
  on public.analytics_event (session_id);
create index if not exists idx_event_name
  on public.analytics_event (site_id, event_name) where event_name is not null;

-- ───────────── RLS：默认全拒，只给管理员读 ─────────────

alter table public.analytics_site enable row level security;
alter table public.analytics_admin enable row level security;
alter table public.analytics_session enable row level security;
alter table public.analytics_event enable row level security;

-- security definer + 固定 search_path：策略里要读 admin 表，
-- 但调用者自己不能扫那张表，所以必须用 definer 函数包一层。
create or replace function public.analytics_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.analytics_admin where user_id = auth.uid());
$$;

drop policy if exists "admin reads site" on public.analytics_site;
create policy "admin reads site" on public.analytics_site
  for select to authenticated using (public.analytics_is_admin());

drop policy if exists "admin reads session" on public.analytics_session;
create policy "admin reads session" on public.analytics_session
  for select to authenticated using (public.analytics_is_admin());

drop policy if exists "admin reads event" on public.analytics_event;
create policy "admin reads event" on public.analytics_event
  for select to authenticated using (public.analytics_is_admin());

-- 显式撑开一层：不写 insert/update/delete 策略，anon 与 authenticated 就一律写不进去，
-- 写入只能来自 Edge Function 的 service_role。
revoke insert, update, delete on public.analytics_site, public.analytics_session, public.analytics_event
  from anon, authenticated;
grant select on public.analytics_site, public.analytics_session, public.analytics_event to authenticated;

-- ───────────── 聚合函数：只给 service_role ─────────────

-- 跳出 = 整段会话只有一次页面浏览；用会话计数，而不是事件计数。
create or replace function public.analytics_summary(
  p_site uuid,
  p_from timestamptz,
  p_to   timestamptz
)
returns table (pageviews bigint, visitors bigint, visits bigint, bounces bigint)
language sql
stable
as $$
  with pv as (
    select count(*) as pageviews, count(distinct session_id) as visitors
      from public.analytics_event
     where site_id = p_site and event_type = 1
       and created_at >= p_from and created_at < p_to
  ), vs as (
    select count(*) as visits
      from public.analytics_session
     where site_id = p_site and created_at >= p_from and created_at < p_to
  ), bo as (
    select count(*) as bounces from (
      select session_id
        from public.analytics_event
       where site_id = p_site and event_type = 1
         and created_at >= p_from and created_at < p_to
       group by session_id
      having count(*) = 1
    ) single_view_sessions
  )
  select pv.pageviews, pv.visitors, vs.visits, bo.bounces from pv, vs, bo;
$$;

-- 时间序列：unit=hour|day。date_trunc 在库内完成分桶，
-- 应用层只做展示，不重复一遍时区/桶宽逻辑。
create or replace function public.analytics_pageviews(
  p_site uuid,
  p_from timestamptz,
  p_to   timestamptz,
  p_unit text default 'hour'
)
returns table (bucket timestamptz, total bigint)
language sql
stable
as $$
  select date_trunc(case when p_unit = 'day' then 'day' else 'hour' end, created_at) as bucket,
         count(*)::bigint as total
    from public.analytics_event
   where site_id = p_site and event_type = 1
     and created_at >= p_from and created_at < p_to
   group by 1
   order by 1;
$$;

-- 维度拆解。
-- 维度名 → SQL 表达式是白名单映射，这是这类「可配置维度」接口唯一的注入面，
-- 绝不把调用方传来的字符串直接拼进 SQL。
create or replace function public.analytics_metrics(
  p_site      uuid,
  p_from      timestamptz,
  p_to        timestamptz,
  p_dimension text,
  p_limit     int default 10
)
returns table (label text, total bigint)
language plpgsql
stable
as $$
 declare
  v_expr text;
  v_join text := '';
  v_type smallint := 1;
begin
  case p_dimension
    when 'path'     then v_expr := 'e.url_path';
    when 'referrer' then v_expr := 'e.referrer_domain';
    when 'event'    then v_expr := 'e.event_name'; v_type := 2;
    when 'browser'  then v_expr := 's.browser';  v_join := 'join public.analytics_session s on s.id = e.session_id';
    when 'os'       then v_expr := 's.os';       v_join := 'join public.analytics_session s on s.id = e.session_id';
    when 'device'   then v_expr := 's.device';   v_join := 'join public.analytics_session s on s.id = e.session_id';
    when 'screen'   then v_expr := 's.screen';   v_join := 'join public.analytics_session s on s.id = e.session_id';
    when 'language' then v_expr := 's.language'; v_join := 'join public.analytics_session s on s.id = e.session_id';
    when 'country'  then v_expr := 's.country';  v_join := 'join public.analytics_session s on s.id = e.session_id';
    else raise exception 'unknown dimension: %', p_dimension;
  end case;

  return query execute format(
    'select %s as label, count(*)::bigint as total
       from public.analytics_event e %s
      where e.site_id = $1 and e.event_type = $2
        and e.created_at >= $3 and e.created_at < $4
        and %s is not null
      group by 1
      order by total desc, label asc
      limit $5',
    v_expr, v_join, v_expr
  ) using p_site, v_type, p_from, p_to, greatest(1, least(p_limit, 50));
end;
$$;

revoke all on function public.analytics_summary(uuid, timestamptz, timestamptz) from anon, authenticated;
revoke all on function public.analytics_pageviews(uuid, timestamptz, timestamptz, text) from anon, authenticated;
revoke all on function public.analytics_metrics(uuid, timestamptz, timestamptz, text, int) from anon, authenticated;

-- ───────────── 初始数据 ─────────────

-- 1) 建站点行，把生成的 id 填进 Edge Function 的 ANALYTICS_SITE_ID；
-- 2) 把自己的用户 id（auth.users.id）插进 analytics_admin，才能登录后看到数据。
insert into public.analytics_site (id, name, domain)
values ('00000000-0000-4000-8000-000000000001', '张文涛 · 个人主页', 'www.zhang-wentao.tech')
on conflict (domain) do nothing;

-- 数据保留：原始事件只留 90 天。个人站的报表窗口不会跨这么久，
-- 清掉旧行能把索引和工作集压在内存里。用 pg_cron 每天跑一次：
-- select cron.schedule('analytics-prune', '20 4 * * *', $$
--   delete from public.analytics_event where created_at < now() - interval '90 days';
--   delete from public.analytics_session where updated_at < now() - interval '90 days';
-- $$);
