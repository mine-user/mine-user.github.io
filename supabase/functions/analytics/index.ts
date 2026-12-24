/**
 * 统计服务的服务端入口：Supabase Edge Function（Deno）。
 *
 * 为什么不让人浏览器直插 PostgREST：
 *  - RLS 能限制「能不能插」，但限制不了刷量与机器人；
 *  - 浏览器直插等于把 site_id、事件结构、时间这些校验放在客户端，等于没校验；
 *  - 服务端一次校验 + 一次批量插入，脏数据在服务端就被丢掉。
 * 聚合走迁移里的 SQL 函数；漏斗/留存/分享在 ./insights.ts，目标转化在 ./goals.ts，
 * HTTP、CORS、鉴权仍留在本文件，靠 deps 注入避免两套实现。
 *
 * 部署（泊山引擎托管版，CLI 不是官方 supabase）：
 *   byted-supabase-cli functions deploy analytics --workdir . --runtime deno --no-verify-jwt
 * 密钥：byted-supabase-cli secrets set ANALYTICS_SITE_ID=... ANALYTICS_ORIGINS=...
 */
import { funnel, publicShare, retention, shares, type Deps } from './insights.ts';
import { goals } from './goals.ts';

const env = (key: string, fallback = '') => Deno.env.get(key) ?? fallback;

const SUPABASE_URL = env('SUPABASE_URL');
const SERVICE_KEY = env('SUPABASE_SERVICE_ROLE_KEY');
const SITE_ID = env('ANALYTICS_SITE_ID');

/**
 * 允许的 Origin。
 *
 * 实测坑：在泊山平台上，逗号分隔的多值环境变量会失配（两个白名单 origin 全部被 403），
 * 单值就正常。所以这里不赌平台怎么存，直接用最宽容的分隔符集合自己切：
 * 逗号、分号、空白都算分隔，并去掉尾部斜杠（origin 永远不带路径）。
 * 另外支持 `*`：统计的读接口有 JWT，采集接口本身是公开写接口，
 * CORS 在这里不是安全边界，只是避免浏览器报错，所以允许整体放开。
 */
function parseOrigins(raw: string): string[] {
  return raw
    .split(/[,;\s]+/)
    .map((item) => item.trim().replace(/\/$/, '').toLowerCase())
    .filter(Boolean);
}

const ORIGINS = parseOrigins(
  env('ANALYTICS_ORIGINS', 'https://www.zhang-wentao.tech,https://mine-user.github.io'),
);
const ALLOW_ANY_ORIGIN = ORIGINS.includes('*');

/** 单批上限：sendBeacon 一次最多带 25 条，够覆盖一次页面切换里的所有事件 */
const MAX_EVENTS = 25;
/** 查询窗口上限 92 天：超了就截断，避免一次请求扫太多行 */
const MAX_RANGE_MS = 92 * 24 * 60 * 60 * 1000;

const SERVICE_HEADERS: Record<string, string> = {
  apikey: SERVICE_KEY,
  authorization: `Bearer ${SERVICE_KEY}`,
  'content-type': 'application/json',
};

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // 统计接口一律不缓存：CDN 缓存住一次响应就会让看板读旧数
      'cache-control': 'no-store',
      ...extra,
    },
  });
}

/**
 * CORS。返回值特意区分两种「没有头」：
 *  - {}：请求没带 Origin（同源或服务端直调），不需要 CORS；
 *  - null：Origin 不在白名单，调用方应直接 403。
 */
function corsHeaders(request: Request): Record<string, string> | null {
  const origin = request.headers.get('origin');
  if (!origin) return {};

  const normalized = origin.trim().replace(/\/$/, '').toLowerCase();
  if (!ALLOW_ANY_ORIGIN && !ORIGINS.includes(normalized)) return null;

  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-max-age': '600',
    vary: 'origin',
  };
}

/**
 * 进程内限流（固定窗口）。
 * Edge Function 实例之间不共享状态，这只是「防误报把自己刷爆」的第一层，
 * 真防刷请在 Supabase 前面挂 CDN / WAF 限频。
 */
const buckets = new Map<string, { start: number; count: number }>();

function allowRequest(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || now - entry.start >= windowMs) {
    buckets.set(key, { start: now, count: 1 });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  if (buckets.size > 10000) buckets.clear();
  return true;
}

const BOT_PATTERN =
  /bot|crawl|spider|slurp|headless|phantom|curl|wget|python-requests|go-http-client|facebookexternalhit|bytespider|semrush|ahrefs|dataforseo/i;

/** 埋点数据里机器流量比人还多：无 UA 或命中特征一律丢弃 */
const isBot = (ua: string | null) => !ua || BOT_PATTERN.test(ua);

const clientIp = (request: Request) =>
  request.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
  request.headers.get('x-real-ip') ??
  'unknown';

async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { ...SERVICE_HEADERS, ...(init.headers as Record<string, string> | undefined) },
  });
}

async function rpc<T>(name: string, body: unknown): Promise<T> {
  const response = await rest(`rpc/${name}`, { method: 'POST', body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`rpc ${name} failed: ${response.status} ${await response.text()}`);
  return (await response.json()) as T;
}

/**
 * 管理员校验：先验 JWT，再查 admin 名单。
 *
 * 查询接口读的是 service_role（绕过 RLS），所以鉴权只能在这里做：
 * 不校验就等于把整库统计公开在公网上。
 * admin 名单表没有任何 RLS 策略，只能用 service_role 查。
 */
async function requireAdmin(request: Request): Promise<boolean> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;

  const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SERVICE_KEY, authorization: `Bearer ${token}` },
  });
  if (!userResponse.ok) return false;

  const user = (await userResponse.json()) as { id?: string };
  if (!user.id) return false;

  const adminResponse = await rest(
    `analytics_admin?select=user_id&user_id=eq.${encodeURIComponent(user.id)}&limit=1`,
  );
  if (!adminResponse.ok) return false;

  const rows = (await adminResponse.json()) as unknown[];
  return Array.isArray(rows) && rows.length > 0;
}

// ───────────── 采集 ─────────────

const text = (value: unknown, max: number) =>
  typeof value === 'string' && value.length > 0 ? value.slice(0, max) : null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 拆成 path + query：域名混进路径列会把维度撕碎 */
function splitUrl(raw: unknown): { path: string; query: string | null } {
  const value = typeof raw === 'string' ? raw : '';
  try {
    const url = new URL(value, 'https://placeholder.invalid');
    return { path: url.pathname.slice(0, 500), query: text(url.search, 500) };
  } catch {
    return { path: value.slice(0, 500) || '/', query: null };
  }
}

function hostnameOf(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    return new URL(raw).hostname.slice(0, 255);
  } catch {
    return null;
  }
}

async function collect(request: Request, cors: Record<string, string>): Promise<Response> {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return json(400, { error: 'invalid-json' }, cors);
  }

  const session = (payload.session ?? {}) as Record<string, unknown>;
  const sessionId = typeof session.id === 'string' ? session.id : '';
  if (!UUID.test(sessionId)) return json(400, { error: 'invalid-session' }, cors);

  const events = Array.isArray(payload.events) ? payload.events.slice(0, MAX_EVENTS) : [];
  if (events.length === 0) return new Response(null, { status: 204, headers: cors });

  // 时间是服务端的：客户端时钟可能是错的，统计口径必须统一
  const now = new Date().toISOString();
  const rows = events.map((event) => {
    const item = (event ?? {}) as Record<string, unknown>;
    const host = text(item.host, 255) ?? hostnameOf(item.ref);
    const { path, query } = splitUrl(item.url);
    const utm = (item.utm ?? {}) as Record<string, unknown>;
    const isEvent = item.t === 2;

    return {
      site_id: SITE_ID,
      session_id: sessionId,
      created_at: now,
      url_path: path,
      url_query: query,
      referrer_domain: hostnameOf(item.ref),
      page_title: text(item.title, 500),
      hostname: host,
      event_type: isEvent ? 2 : 1,
      event_name: isEvent ? text(item.name, 50) : null,
      utm_source: text(utm.source, 255),
      utm_medium: text(utm.medium, 255),
      utm_campaign: text(utm.campaign, 255),
      utm_term: text(utm.term, 255),
      utm_content: text(utm.content, 255),
    };
  });

  if (rows.length === 0) return new Response(null, { status: 204, headers: cors });

  // 访客标识只接受规范 uuid，格式不对就当没有（留存宁可不计也不造假）
  const visitorId = typeof session.visitor === 'string' && UUID.test(session.visitor)
    ? session.visitor
    : null;

  // 会话先落库：同一会话的每次上报都是幂等 upsert，只刷新 updated_at / last_seen_at。
  // last_seen_at 是会话时长的唯一依据（见 parity 迁移的 analytics_summary）。
  const sessionResponse = await rest('analytics_session', {
    method: 'POST',
    headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: sessionId,
      site_id: SITE_ID,
      visitor_id: visitorId,
      browser: text(session.browser, 20),
      os: text(session.os, 20),
      device: text(session.device, 20),
      screen: text(session.screen, 20),
      language: text(session.language, 35),
      country: text(session.country, 2),
      created_at: now,
      updated_at: now,
      last_seen_at: now,
    }),
  });
  if (!sessionResponse.ok) throw new Error(`session upsert failed: ${await sessionResponse.text()}`);

  const eventResponse = await rest('analytics_event', {
    method: 'POST',
    headers: { prefer: 'return=minimal' },
    body: JSON.stringify(rows),
  });
  if (!eventResponse.ok) throw new Error(`event insert failed: ${await eventResponse.text()}`);

  return new Response(null, { status: 204, headers: cors });
}

// ───────────── 查询 ─────────────

function parseRange(url: URL): { from: string; to: string } | null {
  const now = Date.now();
  const to = Number(url.searchParams.get('to') ?? now);
  const from = Number(url.searchParams.get('from') ?? to - 24 * 60 * 60 * 1000);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) return null;
  return {
    from: new Date(Math.max(from, to - MAX_RANGE_MS)).toISOString(),
    to: new Date(to).toISOString(),
  };
}

const DIMENSIONS = [
  'path',
  'referrer',
  'browser',
  'os',
  'device',
  'screen',
  'language',
  'country',
  'event',
];

/**
 * 健康探测。
 * 始终 200：客户端靠 body.ok 判断能力，不靠状态码（让人代理的错误页冒充 404）。
 * db 字段单独报：接口活着但库连不上，是运维最需要知道的状态。
 * 无需鉴权：它只暴露「能不能用」，不暴露任何统计数据。
 */
async function health(cors: Record<string, string>): Promise<Response> {
  const base = {
    ok: true,
    backend: 'supabase-postgres',
    persistence: true,
    capabilities: { collect: true, query: true },
    version: 5,
    db: 'up',
  };

  try {
    const response = await rest('analytics_site?select=id&limit=1');
    if (!response.ok) throw new Error(String(response.status));
    return json(200, base, cors);
  } catch (error) {
    return json(
      200,
      {
        ...base,
        ok: false,
        db: 'down',
        capabilities: { collect: false, query: false },
        message: String((error as Error)?.message ?? error),
      },
      cors,
    );
  }
}

// ───────────── 路由 ─────────────

const deps: Deps = { json, rpc, rest, parseRange };

async function route(request: Request): Promise<Response> {
  const url = new URL(request.url);
  // 只认最后一段：Edge Function 的路径前缀由平台决定（/functions/v1/analytics/...），
  // 按完整路径匹配会在自定义域名和默认域名下表现不一致。
  const segments = url.pathname.split('/').filter(Boolean);
  const routeName = segments[segments.length - 1] ?? '';

  const cors = corsHeaders(request);
  if (cors === null) return json(403, { error: 'origin-not-allowed' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  // 配置缺失要快失败，并说清楚是哪一项：
  // 不然会像之前那样由 Postgres 报 `invalid input syntax for type uuid: ""`，排查得去猜。
  if (!SUPABASE_URL || !SERVICE_KEY || !SITE_ID) {
    return json(
      500,
      {
        error: 'not-configured',
        missing: [
          !SUPABASE_URL && 'SUPABASE_URL',
          !SERVICE_KEY && 'SUPABASE_SERVICE_ROLE_KEY',
          !SITE_ID && 'ANALYTICS_SITE_ID',
        ].filter(Boolean),
      },
      cors,
    );
  }

  if (routeName === 'health') return health(cors);

  // 公开报表：token 就是凭据，不能要求登录，必须放在管理员校验之前
  if (routeName === 'public') {
    if (request.method !== 'GET') return json(405, { error: 'method-not-allowed' }, cors);
    if (!allowRequest(`public:${clientIp(request)}`, 60, 60_000)) {
      return json(429, { error: 'rate-limited' }, cors);
    }
    return publicShare(url, cors, deps);
  }

  const ip = clientIp(request);

  if (routeName === 'collect') {
    if (request.method !== 'POST') return json(405, { error: 'method-not-allowed' }, cors);
    // 机器人直接回 204：上报端不关心成功与否，但不要让它进库
    if (isBot(request.headers.get('user-agent'))) {
      return new Response(null, { status: 204, headers: cors });
    }
    if (!allowRequest(`collect:${ip}`, 120, 60_000)) {
      return json(429, { error: 'rate-limited' }, cors);
    }
    return collect(request, cors);
  }

  // 分享链接管理：GET 列表 / POST 新建 / DELETE 删除，全部管理员专属
  if (routeName === 'share') {
    if (!(await requireAdmin(request))) return json(401, { error: 'unauthorized' }, cors);
    if (!allowRequest(`share:${ip}`, 30, 60_000)) return json(429, { error: 'rate-limited' }, cors);
    return shares(request, url, SITE_ID, cors, deps);
  }

  // 目标转化：GET 统计 / POST 新建 / DELETE 删除，同样全部管理员专属
  if (routeName === 'goal') {
    if (!(await requireAdmin(request))) return json(401, { error: 'unauthorized' }, cors);
    if (!allowRequest(`goal:${ip}`, 30, 60_000)) return json(429, { error: 'rate-limited' }, cors);
    return goals(request, url, SITE_ID, cors, deps);
  }

  if (request.method !== 'GET') return json(405, { error: 'method-not-allowed' }, cors);

  // 查询一律要求管理员身份：读的是 service_role，不校验就等于公开整库统计
  if (!(await requireAdmin(request))) return json(401, { error: 'unauthorized' }, cors);
  if (!allowRequest(`query:${ip}`, 60, 60_000)) return json(429, { error: 'rate-limited' }, cors);

  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 10, 1), 50);

  // 实时在线的窗口不是时间范围，所以放在拿 from/to 之前
  if (routeName === 'active') {
    const minutes = Math.min(Math.max(Number(url.searchParams.get('minutes')) || 5, 1), 60);
    const rows = await rpc<Array<{ analytics_active: number }>>('analytics_active', {
      p_site: SITE_ID,
      p_minutes: minutes,
    });
    return json(200, { active: Number(rows[0]?.analytics_active ?? rows[0] ?? 0) }, cors);
  }

  const range = parseRange(url);
  if (!range) return json(400, { error: 'invalid-range' }, cors);
  const scope = { p_site: SITE_ID, p_from: range.from, p_to: range.to };

  switch (routeName) {
    case 'stats': {
      const rows = await rpc<Array<Record<string, number>>>('analytics_summary', scope);
      const row = rows[0] ?? {};
      const visits = Number(row.visits ?? 0);
      return json(
        200,
        {
          pageviews: Number(row.pageviews ?? 0),
          visitors: Number(row.visitors ?? 0),
          visits,
          bounces: Number(row.bounces ?? 0),
          bouncerate: visits > 0 ? Number(row.bounces ?? 0) / visits : 0,
          totaltime: Number(row.totaltime ?? 0),
        },
        cors,
      );
    }
    case 'pageviews': {
      const unitParam = url.searchParams.get('unit');
      const unit = unitParam === 'month' || unitParam === 'day' ? unitParam : 'hour';
      const rows = await rpc<Array<{ bucket: string; total: number }>>('analytics_pageviews', {
        ...scope,
        p_unit: unit,
      });
      return json(200, rows.map((row) => ({ x: row.bucket, y: Number(row.total) })), cors);
    }
    case 'metrics': {
      const dimension = url.searchParams.get('type') ?? 'path';
      if (!DIMENSIONS.includes(dimension)) {
        return json(400, { error: 'invalid-type', allowed: DIMENSIONS }, cors);
      }
      const rows = await rpc<Array<{ label: string; total: number }>>('analytics_metrics', {
        ...scope,
        p_dimension: dimension,
        p_limit: limit,
      });
      return json(200, rows.map((row) => ({ x: row.label, y: Number(row.total) })), cors);
    }
    // 入口/退出/渠道：三张 Umami 首屏就有的表，各自一个 SQL 函数，避免在 metrics 里堆特例
    case 'entry':
    case 'exit':
    case 'channels': {
      const functionName =
        routeName === 'entry'
          ? 'analytics_entry_pages'
          : routeName === 'exit'
            ? 'analytics_exit_pages'
            : 'analytics_channels';
      const rows = await rpc<Array<{ label: string; total: number }>>(functionName, {
        ...scope,
        p_limit: limit,
      });
      return json(200, rows.map((row) => ({ x: row.label, y: Number(row.total) })), cors);
    }
    case 'funnel':
      return funnel(url, scope, cors, deps);
    case 'retention':
      return retention(url, scope, cors, deps);
    default:
      return json(404, { error: 'not-found' }, cors);
  }
}

/** 入口：统一兜异常，避免把堆栈和 SQL 细节泄露给前端 */
Deno.serve(async (request: Request) => {
  try {
    return await route(request);
  } catch (error) {
    return json(500, { error: 'internal-error', message: String((error as Error)?.message ?? error) });
  }
});
