-- Umami 口径补齐（第二个迁移；不改已合并的首个迁移，保证已部署环境的演进可追溯）
--
-- 首版只够跑通「有数」，这一版把 Umami 看板上剩下的那几个数字补齐：
--   会话时长、实时在线、入口/退出页、渠道归类、月粒度、UTM term/content。

-- UTM 完整四件套：首版只有 source/medium/campaign，广告投放归因需要 term/content。
alter table public.analytics_event add column if not exists utm_term text;
alter table public.analytics_event add column if not exists utm_content text;

-- 会话最后活跃时间：会话时长 = last_seen_at - created_at。
-- 不在事件表里算，因为两个页面之间可能隔很久，那是用户离开而不是浏览时长。
alter table public.analytics_session add column if not exists last_seen_at timestamptz;
update public.analytics_session set last_seen_at = created_at where last_seen_at is null;

-- 概览：多了 totaltime（全站会话时长之和，秒）。
-- 返回列变了，必须 drop 再建（Postgres 不允许 CREATE OR REPLACE 改返回类型）。
drop function if exists public.analytics_summary(uuid, timestamptz, timestamptz);

create function public.analytics_summary(
  p_site uuid,
  p_from timestamptz,
  p_to   timestamptz
)
returns table (pageviews bigint, visitors bigint, visits bigint, bounces bigint, totaltime bigint)
language sql
stable
as $$
  with pv as (
    select count(*) as pageviews, count(distinct session_id) as visitors
      from public.analytics_event
     where site_id = p_site and event_type = 1
       and created_at >= p_from and created_at < p_to
  ), vs as (
    select count(*) as visits,
           -- greatest(...,0) 抵住时钟回拨造成的负数；未写入 last_seen_at 的老数据按 0 时长算
           coalesce(sum(greatest(extract(epoch from (coalesce(last_seen_at, created_at) - created_at)), 0)), 0)::bigint as totaltime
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
  select pv.pageviews, pv.visitors, vs.visits, bo.bounces, vs.totaltime from pv, vs, bo;
$$;

-- 时间序列：多了 month 粒度（长区间看趋势时，逐小时分桶既没必要也画不开）。
drop function if exists public.analytics_pageviews(uuid, timestamptz, timestamptz, text);

create function public.analytics_pageviews(
  p_site uuid,
  p_from timestamptz,
  p_to   timestamptz,
  p_unit text default 'hour'
)
returns table (bucket timestamptz, total bigint)
language sql
stable
as $$
  select date_trunc(
           case p_unit
             when 'month' then 'month'
             when 'day' then 'day'
             else 'hour'
           end,
           created_at
         ) as bucket,
         count(*)::bigint as total
    from public.analytics_event
   where site_id = p_site and event_type = 1
     and created_at >= p_from and created_at < p_to
   group by 1
   order by 1;
$$;

-- 实时在线：最近 N 分钟内有事件的去重会话，与 Umami 的「实时」同口径。
create or replace function public.analytics_active(
  p_site    uuid,
  p_minutes int default 5
)
returns bigint
language sql
stable
as $$
  select count(distinct session_id)::bigint
    from public.analytics_event
   where site_id = p_site
     and created_at >= now() - make_interval(mins => greatest(1, least(p_minutes, 60)));
$$;

-- 入口页 / 退出页：会话内按时间排序取第一条/最后一条。
-- 用 row_number 而不是 min()/max() 聚合，因为同一时间戳的先后需要 id 做次键。
create or replace function public.analytics_entry_pages(
  p_site  uuid,
  p_from  timestamptz,
  p_to    timestamptz,
  p_limit int default 10
)
returns table (label text, total bigint)
language sql
stable
as $$
  with ranked as (
    select url_path,
           row_number() over (partition by session_id order by created_at asc, id asc) as rn
      from public.analytics_event
     where site_id = p_site and event_type = 1
       and created_at >= p_from and created_at < p_to
  )
  select url_path as label, count(*)::bigint as total
    from ranked
   where rn = 1
   group by 1
   order by total desc, label asc
   limit greatest(1, least(p_limit, 50));
$$;

create or replace function public.analytics_exit_pages(
  p_site  uuid,
  p_from  timestamptz,
  p_to    timestamptz,
  p_limit int default 10
)
returns table (label text, total bigint)
language sql
stable
as $$
  with ranked as (
    select url_path,
           row_number() over (partition by session_id order by created_at desc, id desc) as rn
      from public.analytics_event
     where site_id = p_site and event_type = 1
       and created_at >= p_from and created_at < p_to
  )
  select url_path as label, count(*)::bigint as total
    from ranked
   where rn = 1
   group by 1
   order by total desc, label asc
   limit greatest(1, least(p_limit, 50));
$$;

-- 渠道归类：Umami 看板首屏就是这张表，而库里只存了 referrer_domain，
-- 所以归类必须有一处唯一实现，就放在库里（只在 SQL 里改，不用重新部署函数）。
create or replace function public.analytics_channels(
  p_site  uuid,
  p_from  timestamptz,
  p_to    timestamptz,
  p_limit int default 10
)
returns table (label text, total bigint)
language sql
stable
as $$
  with classified as (
    select case
             when utm_medium ~* '^(cpc|ppc|paid|display)$' then 'paid'
             when referrer_domain is null then 'direct'
             when referrer_domain ~* '(google|bing|baidu|sogou|so\.com|yahoo|duckduckgo|yandex|ecosia)' then 'search'
             when referrer_domain ~* '(weibo|zhihu|douyin|tiktok|twitter|x\.com|facebook|instagram|reddit|telegram|t\.me|wechat|weixin|qq\.com|xiaohongshu|bilibili)' then 'social'
             else 'referral'
           end as channel
      from public.analytics_event
     where site_id = p_site and event_type = 1
       and created_at >= p_from and created_at < p_to
  )
  select channel as label, count(*)::bigint as total
    from classified
   group by 1
   order by total desc, label asc
   limit greatest(1, least(p_limit, 50));
$$;

-- 新函数同样只给 service_role；页面角色一律不给。
revoke all on function public.analytics_summary(uuid, timestamptz, timestamptz) from anon, authenticated;
revoke all on function public.analytics_pageviews(uuid, timestamptz, timestamptz, text) from anon, authenticated;
revoke all on function public.analytics_active(uuid, int) from anon, authenticated;
revoke all on function public.analytics_entry_pages(uuid, timestamptz, timestamptz, int) from anon, authenticated;
revoke all on function public.analytics_exit_pages(uuid, timestamptz, timestamptz, int) from anon, authenticated;
revoke all on function public.analytics_channels(uuid, timestamptz, timestamptz, int) from anon, authenticated;

-- 查询侧补一个索引：实时在线与「最近 N 分钟」查询都按 created_at 倒序扫。
create index if not exists idx_event_site_created_desc
  on public.analytics_event (site_id, created_at desc);
