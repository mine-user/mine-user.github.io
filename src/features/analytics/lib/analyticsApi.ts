/**
 * 服务端查询客户端：走自建统计服务（Supabase Edge Function）的各个报表端点。
 *
 * 除 /health 与 /collect 外，所有端点都要求管理员 JWT（见 supabase/functions/analytics
 * 的 requireAdmin），所以这里统一带 Authorization 头；未登录直接抛 not-signed-in，
 * 让 UI 明确提示「先登录」，而不是拿 401 去猜。
 *
 * 为什么不用 @supabase/supabase-js：仓库与 Vercel 都用 `bun install --frozen-lockfile`，
 * 新增依赖必须同时改 lock；看板要的只是十来个 GET/POST，fetch 足够。
 */
import { SITE_ANALYTICS_ROUTES, SITE_ANALYTICS_SERVER } from '@/config/site/analytics';
import { getAuthSession } from './auth';

export type AnalyticsDimension =
  | 'path'
  | 'referrer'
  | 'browser'
  | 'os'
  | 'device'
  | 'screen'
  | 'language'
  | 'country'
  | 'event';

/** 入口/退出/渠道这类「一个维度一张榜」的端点 */
export type RankedRoute = 'entry' | 'exit' | 'channels';

export interface AnalyticsRange {
  /** 毫秒时间戳 */
  from: number;
  to: number;
}

export interface AnalyticsSummary {
  pageviews: number;
  visitors: number;
  visits: number;
  bounces: number;
  /** 0~1，服务端已按 visits 归一 */
  bouncerate: number;
  /** 所有会话时长之和（秒），平均时长 = totaltime / visits */
  totaltime: number;
}

/** 时间序列的 x 是 ISO 时间串，拆解的 x 是维度取值 */
export interface AnalyticsPoint {
  x: string;
  y: number;
}

export interface FunnelStep {
  step: number;
  label: string;
  value: number;
  /** 相对第一步的转化率，0~1 */
  rate: number;
}

export interface RetentionReport {
  weeks: number;
  cohorts: Array<{ cohort: string; values: number[] }>;
}

export interface GoalRow {
  id: string;
  name: string;
  event: string;
  conversions: number;
  sessions: number;
  visitors: number;
  /** sessions / 同期全部会话数，0~1 */
  rate: number;
}

export interface GoalReport {
  range: { from: string; to: string };
  goals: GoalRow[];
  /** 只有请求时带了 event 才有：该目标的按天触发量 */
  series: AnalyticsPoint[] | null;
}

export interface ShareLink {
  id: string;
  token: string;
  note: string | null;
  expires_at: string | null;
  created_at: string;
}

/** /public 的返回：公开页只给这些，没有原始事件与会话明细 */
export interface PublicReport {
  range: { from: string; to: string };
  stats: AnalyticsSummary;
  pageviews: AnalyticsPoint[];
  metrics: Partial<Record<AnalyticsDimension, AnalyticsPoint[]>>;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  params?: Record<string, string | number>;
  body?: unknown;
}

function buildUrl(route: string, params: Record<string, string | number> = {}): URL {
  const url = new URL(`${SITE_ANALYTICS_SERVER}${route}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  return url;
}

async function call<T>(route: string, options: RequestOptions = {}): Promise<T> {
  const session = await getAuthSession();
  if (!session) throw new Error('not-signed-in');

  const hasBody = options.body !== undefined;
  const response = await fetch(buildUrl(route, options.params), {
    method: options.method ?? 'GET',
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(hasBody ? { 'content-type': 'application/json' } : {}),
    },
    body: hasBody ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  // 401 与「没登录」是两种情况：前者多半是 token 过期或账号被移出 admin 名单
  if (response.status === 401) throw new Error('unauthorized');
  if (!response.ok) throw new Error(`analytics-request-${response.status}`);
  // DELETE / collect 这类端点回 204，没有 body
  if (response.status === 204) return undefined as unknown as T;

  return (await response.json()) as T;
}

/** 公开分享页专用：token 本身就是凭据，不带 Authorization */
async function callPublic<T>(params: Record<string, string | number>): Promise<T> {
  const response = await fetch(buildUrl(SITE_ANALYTICS_ROUTES.public, params), { cache: 'no-store' });
  if (response.status === 410) throw new Error('share-expired');
  if (response.status === 404) throw new Error('share-not-found');
  if (!response.ok) throw new Error(`analytics-request-${response.status}`);
  return (await response.json()) as T;
}

export const fetchSummary = (range: AnalyticsRange): Promise<AnalyticsSummary> =>
  call<AnalyticsSummary>(SITE_ANALYTICS_ROUTES.stats, { params: { ...range } });

export const fetchPageviews = (
  range: AnalyticsRange,
  unit: 'hour' | 'day' | 'month' = 'day',
): Promise<AnalyticsPoint[]> =>
  call<AnalyticsPoint[]>(SITE_ANALYTICS_ROUTES.pageviews, { params: { ...range, unit } });

export const fetchMetrics = (
  type: AnalyticsDimension,
  range: AnalyticsRange,
  limit = 10,
): Promise<AnalyticsPoint[]> =>
  call<AnalyticsPoint[]>(SITE_ANALYTICS_ROUTES.metrics, { params: { ...range, type, limit } });

export const fetchRanked = (
  route: RankedRoute,
  range: AnalyticsRange,
  limit = 10,
): Promise<AnalyticsPoint[]> =>
  call<AnalyticsPoint[]>(SITE_ANALYTICS_ROUTES[route], { params: { ...range, limit } });

/** 实时在线人数：窗口是「最近 N 分钟」，与时间范围无关 */
export async function fetchActive(minutes = 5): Promise<number> {
  const body = await call<{ active?: number }>(SITE_ANALYTICS_ROUTES.active, {
    params: { minutes },
  });
  return Number(body.active ?? 0);
}

/** 漏斗：步骤用逗号拼，服务端最多收 8 步、至少要 2 步 */
export const fetchFunnel = (steps: string[], range: AnalyticsRange): Promise<FunnelStep[]> =>
  call<FunnelStep[]>(SITE_ANALYTICS_ROUTES.funnel, {
    params: { ...range, steps: steps.join(',') },
  });

export const fetchRetention = (range: AnalyticsRange, weeks = 8): Promise<RetentionReport> =>
  call<RetentionReport>(SITE_ANALYTICS_ROUTES.retention, { params: { ...range, weeks } });

export const fetchGoals = (range: AnalyticsRange): Promise<GoalReport> =>
  call<GoalReport>(SITE_ANALYTICS_ROUTES.goal, { params: { ...range } });

export const createGoal = (name: string, event: string): Promise<GoalRow | null> =>
  call<GoalRow | null>(SITE_ANALYTICS_ROUTES.goal, { method: 'POST', body: { name, event } });

export const deleteGoal = (id: string): Promise<void> =>
  call<void>(SITE_ANALYTICS_ROUTES.goal, { method: 'DELETE', params: { id } });

export const fetchShares = (): Promise<ShareLink[]> => call<ShareLink[]>(SITE_ANALYTICS_ROUTES.share);

export const createShare = (input: { note?: string; days?: number }): Promise<ShareLink | null> =>
  call<ShareLink | null>(SITE_ANALYTICS_ROUTES.share, { method: 'POST', body: input });

export const deleteShare = (id: string): Promise<void> =>
  call<void>(SITE_ANALYTICS_ROUTES.share, { method: 'DELETE', params: { id } });

export const fetchPublicReport = (token: string, range: AnalyticsRange): Promise<PublicReport> =>
  callPublic<PublicReport>({ token, ...range });
