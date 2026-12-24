/**
 * 报表扩展：漏斗、留存、公共分享链接。
 *
 * 单独成文件是为了让「口径」独立演进：这里只负责 SQL 调用与结果整形，
 * HTTP/CORS/鉴权仍留在 index.ts，通过 deps 注入——
 * 否则 json/rpc 会在这个函数里出现第二套实现，两边迟早漂移。
 */

export interface Deps {
  json: (status: number, body: unknown, extra?: Record<string, string>) => Response;
  rpc: <T>(name: string, body: unknown) => Promise<T>;
  rest: (path: string, init?: RequestInit) => Promise<Response>;
  parseRange: (url: URL) => { from: string; to: string } | null;
}

interface Point {
  x: string;
  y: number;
}

/** 公开分享只给这几张表：再多的报表要登录看 */
const PUBLIC_DIMENSIONS = ['path', 'referrer', 'browser', 'os', 'device'] as const;

const TOKEN = /^[0-9a-f]{16,64}$/i;

/** 漏斗：POST 不合适（不改状态），用 GET + 逗号分隔的步骤 */
export async function funnel(url: URL, scope: Record<string, unknown>, cors: Record<string, string>, deps: Deps): Promise<Response> {
  const steps = (url.searchParams.get('steps') ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);

  if (steps.length < 2) return deps.json(400, { error: 'need-2-steps' }, cors);

  const rows = await deps.rpc<Array<{ step: number; label: string; total: number }>>('analytics_funnel', {
    ...scope,
    p_steps: steps,
  });

  const first = Number(rows[0]?.total ?? 0);
  return deps.json(
    200,
    rows.map((row) => ({
      step: Number(row.step),
      label: row.label,
      // 转化率相对第一步，与 Umami/GA 的漏斗读法一致
      value: Number(row.total),
      rate: first > 0 ? Number(row.total) / first : 0,
    })),
    cors,
  );
}

/** 留存：cohort 周 × week 回访人数 */
export async function retention(url: URL, scope: Record<string, unknown>, cors: Record<string, string>, deps: Deps): Promise<Response> {
  const weeks = Math.min(Math.max(Number(url.searchParams.get('weeks')) || 8, 1), 12);
  const rows = await deps.rpc<Array<{ cohort: string; week: number; visitors: number }>>('analytics_retention', {
    ...scope,
    p_weeks: weeks,
  });

  // 按队列行返回：{ cohorts: [{ cohort, values: [w0, w1, ...] }] }
  const byCohort = new Map<string, number[]>();
  for (const row of rows) {
    const values = byCohort.get(row.cohort) ?? Array.from({ length: weeks }, () => 0);
    values[Number(row.week)] = Number(row.visitors);
    byCohort.set(row.cohort, values);
  }

  return deps.json(
    200,
    { weeks, cohorts: [...byCohort.entries()].map(([cohort, values]) => ({ cohort, values })) },
    cors,
  );
}

/** 分享链接：GET 列表 / POST 新建 / DELETE 删除 */
export async function shares(request: Request, url: URL, siteId: string, cors: Record<string, string>, deps: Deps): Promise<Response> {
  if (request.method === 'GET') {
    const response = await deps.rest(
      `analytics_share?select=id,token,note,expires_at,created_at&site_id=eq.${siteId}&order=created_at.desc&limit=50`,
    );
    if (!response.ok) return deps.json(500, { error: 'list-failed' }, cors);
    return deps.json(200, await response.json(), cors);
  }

  if (request.method === 'POST') {
    let payload: Record<string, unknown> = {};
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      // 空体 = 默认配置（永不过期）
    }
    const days = Number(payload.days);
    const expiresAt = Number.isFinite(days) && days > 0
      ? new Date(Date.now() + Math.min(days, 365) * 86_400_000).toISOString()
      : null;

    const response = await deps.rest('analytics_share', {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({
        site_id: siteId,
        note: typeof payload.note === 'string' ? payload.note.slice(0, 100) : null,
        expires_at: expiresAt,
      }),
    });
    if (!response.ok) return deps.json(500, { error: 'create-failed' }, cors);
    return deps.json(201, (await response.json())[0] ?? null, cors);
  }

  if (request.method === 'DELETE') {
    const id = url.searchParams.get('id') ?? '';
    if (!/^[0-9a-f-]{36}$/i.test(id)) return deps.json(400, { error: 'invalid-id' }, cors);
    const response = await deps.rest(`analytics_share?id=eq.${id}&site_id=eq.${siteId}`, { method: 'DELETE' });
    if (!response.ok) return deps.json(500, { error: 'delete-failed' }, cors);
    return new Response(null, { status: 204, headers: cors });
  }

  return deps.json(405, { error: 'method-not-allowed' }, cors);
}

/**
 * 公开报表：凭 token 读，不需要登录。
 * 只返回 4 个数字、时间序列与 5 张维度表，不返回原始事件、不返回会话维度明细。
 */
export async function publicShare(url: URL, cors: Record<string, string>, deps: Deps): Promise<Response> {
  const token = url.searchParams.get('token') ?? '';
  if (!TOKEN.test(token)) return deps.json(400, { error: 'invalid-token' }, cors);

  const lookup = await deps.rest(
    `analytics_share?select=site_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`,
  );
  if (!lookup.ok) return deps.json(500, { error: 'lookup-failed' }, cors);

  const rows = (await lookup.json()) as Array<{ site_id: string; expires_at: string | null }>;
  const share = rows[0];
  if (!share) return deps.json(404, { error: 'not-found' }, cors);
  if (share.expires_at && new Date(share.expires_at).getTime() <= Date.now()) {
    return deps.json(410, { error: 'expired' }, cors);
  }

  const range = deps.parseRange(url);
  if (!range) return deps.json(400, { error: 'invalid-range' }, cors);
  const scope = { p_site: share.site_id, p_from: range.from, p_to: range.to };

  // 并行：分享页首屏就这几块，串行等三轮没意义
  const [summary, series, ...metrics] = await Promise.all([
    deps.rpc<Array<Record<string, number>>>('analytics_summary', scope),
    deps.rpc<Array<{ bucket: string; total: number }>>('analytics_pageviews', { ...scope, p_unit: 'day' }),
    ...PUBLIC_DIMENSIONS.map((dimension) =>
      deps.rpc<Array<{ label: string; total: number }>>('analytics_metrics', {
        ...scope,
        p_dimension: dimension,
        p_limit: 10,
      }),
    ),
  ]);

  const row = summary[0] ?? {};
  const visits = Number(row.visits ?? 0);
  const shaped: Record<string, Point[]> = {};
  PUBLIC_DIMENSIONS.forEach((dimension, index) => {
    shaped[dimension] = (metrics[index] ?? []).map((item) => ({ x: item.label, y: Number(item.total) }));
  });

  return deps.json(
    200,
    {
      range: { from: range.from, to: range.to },
      stats: {
        pageviews: Number(row.pageviews ?? 0),
        visitors: Number(row.visitors ?? 0),
        visits,
        bounces: Number(row.bounces ?? 0),
        bouncerate: visits > 0 ? Number(row.bounces ?? 0) / visits : 0,
        totaltime: Number(row.totaltime ?? 0),
      },
      pageviews: series.map((item) => ({ x: item.bucket, y: Number(item.total) })),
      metrics: shaped,
    },
    cors,
  );
}
