/**
 * 统计服务的部署形态探测。
 *
 * 站点有两套正式部署，服务端能力不同：
 *  - Vercel（Node 运行时）：有 src/app/api，可以做同源聚合；
 *  - GitHub Pages（静态导出）：CI 构建前会 `rm -rf src/app/api`（见 main.yml），
 *    任何 /api/* 都只能拿到 404 或 SPA 兜底页，默认只能写本机 localStorage。
 *
 * 接入自建统计服务（Supabase Edge Function，见 SITE_ANALYTICS_SERVER）后，
 * 两套部署都改探它：静态托管的站点也能读到服务端聚合数据——这是接入它的最大收益。
 *
 * 判定分两层，先便宜后昂贵：
 *  1) 构建期信号：接了自建服务就直接探它；没接且是静态导出，直接判 local，一个请求都不发；
 *  2) 运行时探测 GET /health：2.5s 超时，按响应决定 server / local。
 *     静态托管与反向代理的兜底页是 200 + HTML，所以必须校验 content-type 与 ok，
 *     只看 res.ok 会把「404 页面」误判成「接口可用」。
 *
 * 状态放在模块级外部 store 里（配 useSyncExternalStore），而不是 useEffect + setState：
 * 后者会在 effect 里同步 setState（react-hooks/set-state-in-effect 会告警），
 * 且 getServerSnapshot 与首帧同值，不会出现 hydration 分支漂移。
 */
import {
  SITE_ANALYTICS_ROUTES,
  SITE_ANALYTICS_SERVER,
  SITE_ANALYTICS_SERVER_ENABLED,
} from '@/config/site/analytics';
import { IS_PAGES_DEPLOY, SITE_BASE_PATH } from '@/config/site/export';

/** 构建形态：pages = GitHub Pages 静态导出；server = 带 Node 运行时的部署 */
export type AnalyticsBuild = 'pages' | 'server';

/** 看板实际使用的数据源：unknown = 还没判定完 */
export type AnalyticsSource = 'unknown' | 'server' | 'local';

/** 探测目标：supabase = 自建统计服务；same-origin = 站点自带 /api；none = 没有可探端 */
export type AnalyticsEndpoint = 'supabase' | 'same-origin' | 'none';

/** 降级原因，用于在界面上解释「为什么只能看本机」 */
export type AnalyticsDegradeReason =
  | 'static-export'
  | 'not-configured'
  | 'endpoint-missing'
  | 'timeout'
  | 'bad-response';

/** GET /health 的响应体（服务端 truthful 上报自己的能力，客户端只认这几个字段） */
export interface AnalyticsHealth {
  ok: boolean;
  /** 服务端实现标识：supabase-postgres / skeleton … */
  backend: string;
  /** 是否已接持久化存储；false 表示看板仍只能读本机 */
  persistence: boolean;
  capabilities: { collect: boolean; query: boolean };
  /** 数据库连通性，仅自建服务会上报 */
  db?: string;
}

export interface AnalyticsDeployment {
  build: AnalyticsBuild;
  endpoint: AnalyticsEndpoint;
  source: AnalyticsSource;
  health: AnalyticsHealth | null;
  reason: AnalyticsDegradeReason | null;
}

/** 探测超时：看板是管理页，宁可按本机降级，不要让首屏等接口 */
const PROBE_TIMEOUT_MS = 2500;

/** 接入自建服务时两套部署都探它；否则只有主站能探同源路由 */
const healthUrl = () =>
  SITE_ANALYTICS_SERVER_ENABLED
    ? `${SITE_ANALYTICS_SERVER}${SITE_ANALYTICS_ROUTES.health}`
    : `${SITE_BASE_PATH}/api/analytics/health`;

function buildState(): AnalyticsDeployment {
  const build: AnalyticsBuild = IS_PAGES_DEPLOY ? 'pages' : 'server';

  if (SITE_ANALYTICS_SERVER_ENABLED) {
    return { build, endpoint: 'supabase', source: 'unknown', health: null, reason: null };
  }

  if (build === 'pages') {
    // 静态托管没有 /api，探测必然 404：构建期就定论，不发无谓请求
    return { build, endpoint: 'none', source: 'local', health: null, reason: 'static-export' };
  }

  return { build, endpoint: 'same-origin', source: 'unknown', health: null, reason: null };
}

let state = buildState();
const listeners = new Set<() => void>();
let inflight: Promise<void> | null = null;

function degraded(reason: AnalyticsDegradeReason): AnalyticsDeployment {
  return { build: state.build, endpoint: state.endpoint, source: 'local', health: null, reason };
}

function publish(next: AnalyticsDeployment): void {
  state = next;
  for (const listener of listeners) listener();
}

/** useSyncExternalStore 的快照函数：引用只在状态真正变化时更新 */
export const getAnalyticsDeployment = (): AnalyticsDeployment => state;

/** 订阅即触发探测（幂等：已判定过或正在探测时直接短路） */
export function subscribeAnalyticsDeployment(listener: () => void): () => void {
  listeners.add(listener);
  void probeAnalyticsDeployment();
  return () => {
    listeners.delete(listener);
  };
}

async function runProbe(): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const res = await fetch(healthUrl(), {
      cache: 'no-store',
      // 自建服务是跨域的，不靠 cookie 鉴权（/health 本身是公开能力探测）
      credentials: 'omit',
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });

    if (!res.ok) {
      publish(degraded(res.status === 404 ? 'endpoint-missing' : 'bad-response'));
      return;
    }

    // 静态托管的兜底页 / 反向代理的错误页是 200 + HTML，不能只看 res.ok
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      publish(degraded('bad-response'));
      return;
    }

    const health = (await res.json()) as AnalyticsHealth;
    if (!health || health.ok !== true) {
      publish(degraded('bad-response'));
      return;
    }

    // 接口在线但没接库（skeleton）也是 local：有服务端不会让数据凭空变成聚合的
    publish({
      build: state.build,
      endpoint: state.endpoint,
      source: health.persistence ? 'server' : 'local',
      health,
      reason: health.persistence ? null : 'not-configured',
    });
  } catch (error) {
    const aborted =
      controller.signal.aborted || (error instanceof Error && error.name === 'AbortError');
    publish(degraded(aborted ? 'timeout' : 'endpoint-missing'));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 探测一次统计后端。
 * @param force 忽略「已判定」缓存，用于界面上的「重新检测」按钮
 */
export async function probeAnalyticsDeployment(force = false): Promise<void> {
  if (state.endpoint === 'none') return; // 无可探端：构建期已定论
  if (typeof window === 'undefined') return;
  if (inflight) return inflight;
  if (!force && state.source !== 'unknown') return;

  inflight = runProbe().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** 回到初始态并重探（界面的「重新检测」按钮） */
export function resetAnalyticsDeployment(): Promise<void> {
  publish(buildState());
  return probeAnalyticsDeployment(true);
}
