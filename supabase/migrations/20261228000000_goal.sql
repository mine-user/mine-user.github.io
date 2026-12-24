-- 目标转化（Goals）：对齐 Umami 的 Goals 能力
--
-- 口径（与 Umami 一致）：
--   conversions = 事件触发次数（同一人反复触发算多次，这是「转化量」）
--   sessions    = 触发过该事件的会话数（去重）
--   visitors    = 触发过该事件的访客数（去重，依赖 insights 迁移加的 visitor_id）
--   rate        = sessions / 同期全部会话数
--
-- 为什么 goal 只绑事件、不绑路径：
-- 「某个页面的到达」本质是漏斗的一步，/funnel 已经能表达；
-- 而「注册成功」「点击下载」这类动作只有自定义事件知道。
-- 两套语义混在一个表里，后面一定会出现「这条 goal 到底算页还是算事件」的歧义。

create table if not exists public.analytics_goal (
  id         uuid primary key default gen_random_uuid(),
  site_id    uuid not null references public.analytics_site (id) on delete cascade,
  name       text not null,
  event      text not null,
  created_at timestamptz not null default now(),
  -- 同名目标在同一个站点里没有意义，直接在库里拦掉
  unique (site_id, name)
);

create index if not exists idx_goal_site on public.analytics_goal (site_id);
-- 按事件名回查事件表时要走这个索引（event_type = 2 才是自定义事件）
create index if not exists idx_event_site_name
  on public.analytics_event (site_id, event_name)
  where event_type = 2;

-- 与其它 analytics_* 表一致：不开任何 RLS 策略，外部只能经 Edge Function 的
-- /goal（管理员 JWT）读写；表本身对 anon/authenticated 全拒。
alter table public.analytics_goal enable row level security;
revoke all on public.analytics_goal from anon, authenticated;

-- ───────────── 目标统计 ─────────────
-- 分子按 goal 聚合，分母是同期全部会话，一次算完避免前端自己除以零。
create or replace function public.analytics_goal_stats(
  p_site uuid,
  p_from timestamptz,
  p_to   timestamptz
)
returns table (
  id          uuid,
  name        text,
  event       text,
  conversions bigint,
  sessions    bigint,
  visitors    bigint,
  rate        numeric
)
language sql
stable
as $$
  with base as (
    select s.id as session_id, s.visitor_id
      from public.analytics_session s
     where s.site_id = p_site
       and s.created_at >= p_from and s.created_at < p_to
  ), total as (
    select count(*)::bigint as sessions,
           count(distinct b.visitor_id)::bigint as visitors
      from base b
  ), hits as (
    select g.id,
           count(*)::bigint as conversions,
           count(distinct e.session_id)::bigint as sessions,
           count(distinct s.visitor_id)::bigint as visitors
      from public.analytics_goal g
      join public.analytics_event e
        on e.site_id = g.site_id
       and e.event_type = 2
       and e.event_name = g.event
       and e.created_at >= p_from and e.created_at < p_to
      left join public.analytics_session s on s.id = e.session_id
     where g.site_id = p_site
     group by g.id
  )
  select g.id,
         g.name,
         g.event,
         coalesce(h.conversions, 0)::bigint,
         coalesce(h.sessions, 0)::bigint,
         coalesce(h.visitors, 0)::bigint,
         case
           when t.sessions > 0
             then round(coalesce(h.sessions, 0)::numeric / t.sessions, 4)
           else 0
         end as rate
    from public.analytics_goal g
   cross join total t
    left join hits h on h.id = g.id
   where g.site_id = p_site
   order by g.created_at asc;
$$;

-- ───────────── 目标趋势 ─────────────
-- 单个目标按时间桶的触发量，供目标面板画小图。
-- bucket 直接回 timestamptz，格式化交给 Edge Function，避免在 SQL 里再多一套时区约定。
create or replace function public.analytics_goal_series(
  p_site  uuid,
  p_from  timestamptz,
  p_to    timestamptz,
  p_event text,
  p_unit  text default 'day'
)
returns table (bucket timestamptz, total bigint)
language sql
stable
as $$
  select date_trunc(
           case when p_unit in ('hour', 'day', 'week', 'month') then p_unit else 'day' end,
           e.created_at
         ) as bucket,
         count(*)::bigint as total
    from public.analytics_event e
   where e.site_id = p_site
     and e.event_type = 2
     and e.event_name = p_event
     and e.created_at >= p_from and e.created_at < p_to
   group by 1
   order by 1;
$$;

revoke all on function public.analytics_goal_stats(uuid, timestamptz, timestamptz) from anon, authenticated;
revoke all on function public.analytics_goal_series(uuid, timestamptz, timestamptz, text, text) from anon, authenticated;
