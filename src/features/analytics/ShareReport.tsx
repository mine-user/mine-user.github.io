'use client';

import { useEffect, useState } from 'react';
import { fetchPublicReport, type PublicReport } from './lib/analyticsApi';
import {
  Bars,
  MetricCard,
  Notice,
  Panel,
  TrendChart,
  formatDuration,
  formatNumber,
  formatPercent,
} from './ui';

const DAY_MS = 24 * 60 * 60 * 1000;
/** 公开页固定看最近 30 天：分享出去的链接不该带一堆可调参数 */
const SHARE_DAYS = 30;

function describeError(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : String(cause);
  if (message === 'share-expired') return '这个分享链接已过期，请向站点主人要一条新的。';
  if (message === 'share-not-found') return '链接不存在，可能已经被删除。';
  if (message === 'missing-token') return '网址缺少 token，请确认链接是完整复制来的。';
  return `读取失败：${message}`;
}

/**
 * 公开分享页：凭 URL 里的 token 读 /public，不需要登录。
 *
 * token 从 window.location 读而不是 useSearchParams：
 * GitHub Pages 是静态导出，useSearchParams 会把整页拽进 Suspense 边界，
 * 这个页面本来就只有客户端一件事要做，直接读 location 更省事。
 */
export function ShareReport() {
  const [report, setReport] = useState<PublicReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    void (async () => {
      try {
        const token = new URLSearchParams(window.location.search).get('token') ?? '';
        if (!token) throw new Error('missing-token');
        const to = Date.now();
        const next = await fetchPublicReport(token, { from: to - SHARE_DAYS * DAY_MS, to });
        if (alive) setReport(next);
      } catch (cause) {
        if (alive) setError(describeError(cause));
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 text-gray-200">
      <header className="mb-5">
        <h1 className="text-lg font-semibold text-gray-100">网站统计 · 只读分享</h1>
        <p className="mt-1 text-xs text-gray-500">
          最近 {SHARE_DAYS} 天 · 数据来自站点主人的自建统计服务，只包含聚合结果，不含原始事件与会话明细。
        </p>
      </header>

      <div className="space-y-4">
        {error ? <Notice tone="error">{error}</Notice> : null}

        {!report && !error ? <p className="text-xs text-gray-500">正在读取…</p> : null}

        {report ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard label="访客" value={formatNumber(report.stats.visitors)} />
              <MetricCard label="浏览量" value={formatNumber(report.stats.pageviews)} />
              <MetricCard label="访问次数" value={formatNumber(report.stats.visits)} />
              <MetricCard label="跳出率" value={formatPercent(report.stats.bouncerate)} />
            </div>

            <Panel title="浏览量趋势" hint="按天">
              <TrendChart points={report.pageviews} />
            </Panel>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Panel title="页面">
                <Bars points={report.metrics.path ?? []} />
              </Panel>
              <Panel title="来源">
                <Bars points={report.metrics.referrer ?? []} />
              </Panel>
              <Panel title="浏览器">
                <Bars points={report.metrics.browser ?? []} />
              </Panel>
              <Panel title="操作系统">
                <Bars points={report.metrics.os ?? []} />
              </Panel>
              <Panel title="设备">
                <Bars points={report.metrics.device ?? []} />
              </Panel>
              <Panel title="平均停留" hint="按访问次数平均">
                <p className="text-lg font-semibold tabular-nums text-gray-100">
                  {formatDuration(
                    report.stats.visits > 0 ? report.stats.totaltime / report.stats.visits : 0,
                  )}
                </p>
              </Panel>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
