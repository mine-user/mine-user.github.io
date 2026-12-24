-- 报表能力：漏斗、留存、公共分享链接
--
-- 说明：漏斗/留存在 Umami 开源版里没有（属 Cloud 能力），这里按 Cloud 的口径自己实现：
--   漏斗 = 同一会话内按时间顺序走通 step1 → step2 → ... 的会话数；
--   留存 = 以「访客首次来访的那一周」为队列，看后续每周回访人数。
-- 留存必须有稳定的访客标识，而首版只有会话 id（一次访问就没），
-- 所以这一版给会话补 visitor_id：由前端 localStorage 生成并持久，可被用户清掉。

-- 访客标识：留空则不计入留存（宁缺毋滥，不用 IP+UA 指纹冒充）。
alter table public.analytics_session add column if not exists visitor_id uuid;

create index if not exists idx_session_site_visitor
  on public.analytics_session (site_id, visitor_id) where visitor_id is not null;

-- ───────────── 公共分享链接 ─────────────
-- 口径：一条 token 对应「某站点的只读报表」，默认 30 天过期，可不填则永不过期。
-- token 用 18 字节随机数（36 位十六进制），猜不到，所以不需要额外口令。
create table if not exists public.analytics_share (
  id         uuid primary key default gen_random_uuid(),
  site_id    uuid not null references public.analytics_site (id) on delete cascade,
  token      text not null unique default encode(gen_random_bytes(18), 'hex'),
  note       text,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_share_token on public.analytics_share (token);

-- 不开任何 RLS 策略：外部只能通过 Edge Function 的 /public?token= 读，
-- 而那个端点会把响应限在几条聚合上，不会把原始事件吐出去。
alter table public.analytics_share enable row level security;
revoke all on public.analytics_share from anon, authenticated;

-- ───────────── 漏斗 ─────────────
-- 返回每一步的 label 与到达人次，首步 = 进入过该页的会话数。
-- 实现要点：每步取「该会话中该页首次出现的序号（pos）」，
-- 递归要求 pos 严格递增，才能保证顺序真实发生而不是乱序点击。
create or replace function public.analytics_funnel(
  p_site  uuid,
  p_from  timestamptz,
  p_to    timestamptz,
  p_steps text[]
)
returns table (step int, label text, total bigint)
language sql
stable
as $$
  with marked as (
    select session_id, url_path,
           row_number() over (partition by session_id order by created_at asc, id asc) as pos
      from public.analytics_event
     where site_id = p_site and event_type = 1
       and created_at >= p_from and created_at < p_to
  ), steps as (
    select i, p_steps[i] as path from generate_subscripts(p_steps, 1) as i
  ), firsts as (
    select s.i, m.session_id, min(m.pos) as pos
      from steps s
      join marked m on m.url_path = s.path
     group by 1, 2
  ), chain as (
    select session_id, 1 as step, pos from firsts where i = 1
    union all
    select c.session_id, c.step + 1, f.pos
      from chain c
      join firsts f on f.session_id = c.session_id and f.i = c.step + 1 and f.pos > c.pos
  )
  select s.i as step,
         s.path as label,
         coalesce((select count(*) from chain c where c.step = s.i), 0)::bigint as total
    from steps s
   order by s.i;
$$;

-- ───────────── 留存 ─────────────
-- cohort = 访客首次来访所在周；week = 之后第几周（0 = 当周）。
-- 用「周」而不是「日」：个人站日活太小，按天切全是 0，看不出任何东西。
create or replace function public.analytics_retention(
  p_site   uuid,
  p_from   timestamptz,
  p_to     timestamptz,
  p_weeks  int default 8
)
returns table (cohort date, week int, visitors bigint)
language sql
stable
as $$
  with visits as (
    select visitor_id, date_trunc('week', created_at)::date as wk
      from public.analytics_session
     where site_id = p_site and visitor_id is not null
       and created_at >= p_from and created_at < p_to
     group by 1, 2
  ), firsts as (
    select visitor_id, min(wk) as cohort from visits group by 1
  ), joined as (
    select f.cohort, v.wk, v.visitor_id
      from visits v join firsts f using (visitor_id)
  )
  select cohort,
         ((wk - cohort) / 7)::int as week,
         count(distinct visitor_id)::bigint as visitors
    from joined
   where ((wk - cohort) / 7) < greatest(1, least(p_weeks, 12))
   group by 1, 2
   order by 1, 2;
$$;

revoke all on function public.analytics_funnel(uuid, timestamptz, timestamptz, text[]) from anon, authenticated;
revoke all on function public.analytics_retention(uuid, timestamptz, timestamptz, int) from anon, authenticated;
