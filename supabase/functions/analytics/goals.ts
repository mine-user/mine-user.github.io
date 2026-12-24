/**
 * 目标转化（Goals）：对齐 Umami 的 Goals。
 *
 * 分工与 insights.ts 一致：这里只做参数校验、SQL 调用与结果整形，
 * HTTP / CORS / 鉴权留在 index.ts，通过 deps 注入——
 * 否则 json/rpc 会在这个文件里出现第二套实现，两边迟早漂移。
 */
import type { Deps } from './insights.ts';

const NAME_MAX = 50;
const EVENT_MAX = 50;

interface GoalRow {
  id: string;
  name: string;
  event: string;
  conversions: number;
  sessions: number;
  visitors: number;
  rate: number;
}

/** 空白与超长一律视为没填：goal 名会出现在看板上，脏数据比缺数据更烦 */
function clean(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

/**
 * GET    列表 + 同期统计（带 event 时额外返回该目标的趋势）
 * POST   { name, event } 新建
 * DELETE ?id= 删除
 * 三个方法都要求管理员 JWT，鉴权在 index.ts 的 route 里统一做。
 */
export async function goals(
  request: Request,
  url: URL,
  siteId: string,
  cors: Record<string, string>,
  deps: Deps,
): Promise<Response> {
  if (request.method === 'GET') {
    const range = deps.parseRange(url);
    if (!range) return deps.json(400, { error: 'invalid-range' }, cors);

    const rows = await deps.rpc<GoalRow[]>('analytics_goal_stats', {
      p_site: siteId,
      p_from: range.from,
      p_to: range.to,
    });

    // 只有指定了 event 才查趋势：列表页不需要 N 条时间序列，一次多打 N-1 轮 RPC
    const event = clean(url.searchParams.get('event'), EVENT_MAX);
    const series = event
      ? (
          await deps.rpc<Array<{ bucket: string; total: number }>>('analytics_goal_series', {
            p_site: siteId,
            p_from: range.from,
            p_to: range.to,
            p_event: event,
            p_unit: url.searchParams.get('unit') === 'hour' ? 'hour' : 'day',
          })
        ).map((row) => ({ x: new Date(row.bucket).toISOString(), y: Number(row.total) }))
      : null;

    return deps.json(
      200,
      {
        range,
        // 没有配置 goal 与「配了但数据为 0」是两种状态，前端靠数组长度区分
        goals: rows.map((row) => ({
          id: row.id,
          name: row.name,
          event: row.event,
          conversions: Number(row.conversions),
          sessions: Number(row.sessions),
          visitors: Number(row.visitors),
          rate: Number(row.rate),
        })),
        series,
      },
      cors,
    );
  }

  if (request.method === 'POST') {
    let payload: Record<string, unknown> = {};
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      return deps.json(400, { error: 'invalid-json' }, cors);
    }

    const name = clean(payload.name, NAME_MAX);
    const event = clean(payload.event, EVENT_MAX);
    if (!name || !event) return deps.json(400, { error: 'invalid-payload' }, cors);

    const response = await deps.rest('analytics_goal', {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({ site_id: siteId, name, event }),
    });
    // 唯一约束冲突（同站点同名）是用户能自己解决的错误，单独给 409 而不是 500
    if (response.status === 409) return deps.json(409, { error: 'duplicate-name' }, cors);
    if (!response.ok) return deps.json(500, { error: 'create-failed' }, cors);
    return deps.json(201, (await response.json())[0] ?? null, cors);
  }

  if (request.method === 'DELETE') {
    const id = url.searchParams.get('id') ?? '';
    if (!/^[0-9a-f-]{36}$/i.test(id)) return deps.json(400, { error: 'invalid-id' }, cors);
    const response = await deps.rest(`analytics_goal?id=eq.${id}&site_id=eq.${siteId}`, {
      method: 'DELETE',
    });
    if (!response.ok) return deps.json(500, { error: 'delete-failed' }, cors);
    // 删掉了就是删掉了，不查回来确认：多一次往返换不到更可靠的结果
    return new Response(null, { status: 204, headers: cors });
  }

  return deps.json(405, { error: 'method-not-allowed' }, cors);
}
