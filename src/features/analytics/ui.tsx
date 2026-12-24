/**
 * 看板共用的小零件：格式化函数 + 面板/榜单/趋势图。
 *
 * 单独成文件是为了让 ServerDashboard 与目标/分享/公开页共用同一套排版，
 * 避免每个面板各自写一遍 tailwind 类名而慢慢漂移。
 */
import type { ReactNode } from 'react';
import type { AnalyticsPoint } from './lib/analyticsApi';

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(Math.round(value));
}

export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '0%';
  return `${(ratio * 100).toFixed(1)}%`;
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${total % 60}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** ISO 时间串 → 「12-25 09:00」这种能看的刻度 */
export function formatBucket(iso: string, withTime = true): string {
  if (!iso) return '';
  const text = iso.replace('T', ' ').replace('Z', '');
  return withTime ? text.slice(5, 16) : text.slice(0, 10);
}

export function Panel({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-white/10 bg-[#1e2025] p-4">
      <header className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-gray-200">{title}</h2>
        {hint ? <span className="text-[11px] text-gray-500">{hint}</span> : null}
      </header>
      {children}
    </section>
  );
}

export function MetricCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#1e2025] px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-gray-500">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums text-gray-100">{value}</div>
      {hint ? <div className="mt-0.5 text-[11px] text-gray-500">{hint}</div> : null}
    </div>
  );
}

/** 横向榜单：一行一个维度值，长度按本榜最大值归一 */
export function Bars({ points, empty = '暂无数据' }: { points: AnalyticsPoint[]; empty?: string }) {
  if (points.length === 0) return <p className="text-xs text-gray-500">{empty}</p>;

  const max = Math.max(...points.map((point) => point.y), 1);
  const total = points.reduce((sum, point) => sum + point.y, 0);

  return (
    <ul className="space-y-2">
      {points.map((point) => (
        <li key={point.x}>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="truncate text-gray-300" title={point.x}>
              {point.x || '(direct)'}
            </span>
            <span className="shrink-0 tabular-nums text-gray-400">
              {formatNumber(point.y)}
              {total > 0 ? (
                <span className="ml-1 text-gray-600">{formatPercent(point.y / total)}</span>
              ) : null}
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5">
            <div
              className="h-full rounded-full bg-blue-500"
              style={{ width: `${Math.max((point.y / max) * 100, 1)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** 竖向柱状图：只用 CSS，不引图表库（依赖锁死，见 analyticsApi 顶部注释） */
export function TrendChart({ points }: { points: AnalyticsPoint[] }) {
  if (points.length === 0) return <p className="text-xs text-gray-500">暂无数据</p>;

  const max = Math.max(...points.map((point) => point.y), 1);
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <div>
      <div className="flex h-32 items-end gap-[2px]">
        {points.map((point) => (
          <div
            key={point.x}
            className="group flex h-full flex-1 flex-col justify-end"
            title={`${formatBucket(point.x)} · ${point.y}`}
          >
            <div
              className="w-full rounded-t bg-blue-500/70 transition-colors group-hover:bg-blue-400"
              style={{ height: `${Math.max((point.y / max) * 100, 2)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-gray-600">
        <span>{formatBucket(first?.x ?? '')}</span>
        <span>{formatBucket(last?.x ?? '')}</span>
      </div>
    </div>
  );
}

export function Notice({ tone, children }: { tone: 'error' | 'info'; children: ReactNode }) {
  const style =
    tone === 'error'
      ? 'border-red-500/30 bg-red-500/10 text-red-200'
      : 'border-white/10 bg-white/5 text-gray-300';
  return <div className={`rounded-xl border px-3 py-2 text-xs ${style}`}>{children}</div>;
}
