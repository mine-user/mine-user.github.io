/**
 * 服务端查询客户端：走自建统计服务的 /stats /pageviews /metrics。
 *
 * 这三个接口在 Edge Function 里要求管理员 JWT（见 supabase/functions/analytics
 * 的 requireAdmin），所以这里统一带 Authorization 头；未登录直接不请求。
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
  bouncerate: number;
}

/** 时间序列的 x 是 ISO 时间串，拆解的 x 是维度取值 */
export interface AnalyticsPoint {
  x: string;
  y: number;
}

async function getJson<T>(route: string, params: Record<string, string | number>): Promise<T> {
  const session = await getAuthSession();
  if (!session) throw new Error('not-signed-in');

  const url = new URL(`${SITE_ANALYTICS_SERVER}${route}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));

  const response = await fetch(url, {
    headers: { authorization: `Bearer ${session.accessToken}` },
    cache: 'no-store',
  });
  if (response.status === 401) throw new Error('unauthorized');
  if (!response.ok) throw new Error(`analytics-request-${response.status}`);

  return (await response.json()) as T;
}

export const fetchSummary = (range: AnalyticsRange): Promise<AnalyticsSummary> =>
  getJson<AnalyticsSummary>(SITE_ANALYTICS_ROUTES.stats, { ...range });

export const fetchPageviews = (
  range: AnalyticsRange,
  unit: 'hour' | 'day' = 'hour',
): Promise<AnalyticsPoint[]> =>
  getJson<AnalyticsPoint[]>(SITE_ANALYTICS_ROUTES.pageviews, { ...range, unit });

export const fetchMetrics = (
  type: AnalyticsDimension,
  range: AnalyticsRange,
  limit = 10,
): Promise<AnalyticsPoint[]> =>
  getJson<AnalyticsPoint[]>(SITE_ANALYTICS_ROUTES.metrics, { ...range, type, limit });
