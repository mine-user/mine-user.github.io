'use client';

import { resetAnalyticsDeployment, type AnalyticsDeployment } from './lib/deployment';
import { useAnalyticsDeployment } from './lib/useAnalyticsDeployment';

interface Copy {
  tone: 'ok' | 'warn' | 'idle';
  title: string;
  detail: string;
}

/** 服务端实现名 → 界面上的短标签 */
const backendLabel = (dep: AnalyticsDeployment) =>
  dep.health?.backend === 'supabase-postgres' ? 'Supabase' : '服务端';

/** 把内部状态翻译成人能读的一句话（双部署适配的可见证据） */
function describe(dep: AnalyticsDeployment): Copy {
  if (dep.source === 'server') {
    return {
      tone: 'ok',
      title: `服务端聚合 · ${backendLabel(dep)}`,
      detail: '健康探测通过且服务端已接存储，看板数据来自服务端数据库，Vercel 与 Pages 共用同一份。',
    };
  }

  switch (dep.reason) {
    case 'static-export':
      return {
        tone: 'idle',
        title: '本机数据 · 静态部署',
        detail:
          '构建期即判定为静态部署且未接入自建统计服务：GitHub Pages 上没有 /api，统计只写本机 localStorage，跨访客聚合需要服务端。',
      };
    case 'not-configured':
      return {
        tone: 'warn',
        title: '服务端接口在线 · 未接数据库',
        detail:
          '健康探测通过，但服务端 persistence=false（skeleton 实现），看板仍读本机数据；接库后这里会自动切成服务端聚合。',
      };
    case 'timeout':
      return {
        tone: 'warn',
        title: '服务端无响应 · 已降级',
        detail:
          dep.endpoint === 'supabase'
            ? '自建统计服务的 /health 探测超时，先按本机数据展示；去 Supabase 控制台看函数是否正常、密钥是否过期。'
            : '探测 /api/analytics/health 超时，先按本机数据展示；检查部署健康度或中间层是否拦了该路径。',
      };
    case 'endpoint-missing':
      return {
        tone: 'warn',
        title: '无服务端 · 已降级',
        detail:
          dep.endpoint === 'supabase'
            ? '自建统计服务的 /health 返回 404 或网络错误（函数未部署 / 域名写错 / CORS 未放行当前源），看板只读本机数据。'
            : '探测 /api/analytics/health 返回 404 或网络错误，按静态部署处理，看板只读本机数据。',
      };
    case 'bad-response':
      return {
        tone: 'warn',
        title: '服务端响应异常 · 已降级',
        detail:
          '响应不是 JSON 或 ok=false（反向代理/静态托管的 200 + HTML 兜底页常见此情形），看板只读本机数据。',
      };
    default:
      return {
        tone: 'idle',
        title: '检测中',
        detail:
          dep.endpoint === 'supabase'
            ? '正在探测自建统计服务的 /health…'
            : '正在探测 /api/analytics/health…',
      };
  }
}

const TONE: Record<Copy['tone'], { dot: string; title: string }> = {
  ok: { dot: 'bg-green-400', title: 'text-green-300' },
  warn: { dot: 'bg-amber-400', title: 'text-amber-300' },
  idle: { dot: 'bg-gray-400', title: 'text-gray-300' },
};

/**
 * 统计看板左下角的部署/数据源指示器。
 *
 * 配色沿用看板自身的暗色面板（#1e2025 + white/10），不引入浅色元素；
 * 固定定位而不插进 Dashboard 布局，避免为一颗状态条去改那个组件。
 */
export function DeploymentBadge() {
  const dep = useAnalyticsDeployment();
  const copy = describe(dep);
  const tone = TONE[copy.tone];

  return (
    <div className="fixed bottom-3 left-3 z-50 w-[min(92vw,26rem)] rounded-xl border border-white/10 bg-[#1e2025]/95 px-3 py-2 shadow-xl backdrop-blur">
      <div className="flex items-center gap-2 text-xs">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} />
        <span className={`truncate font-medium ${tone.title}`}>{copy.title}</span>
        <button
          type="button"
          onClick={() => {
            void resetAnalyticsDeployment();
          }}
          className="ml-auto shrink-0 rounded-md px-2 py-0.5 text-[11px] text-gray-400 transition-colors hover:bg-white/5 hover:text-gray-200"
        >
          重新检测
        </button>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-gray-500">{copy.detail}</p>
    </div>
  );
}
