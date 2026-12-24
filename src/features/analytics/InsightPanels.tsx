'use client';

import { useState } from 'react';
import { csvFileName, downloadCsv, toCsv, type CsvColumn } from './lib/exportCsv';
import {
  fetchFunnel,
  type AnalyticsPoint,
  type FunnelStep,
  type RetentionReport,
} from './lib/analyticsApi';
import type { ServerAnalyticsData } from './lib/useServerAnalytics';
import { Panel, formatNumber, formatPercent } from './ui';

const INPUT =
  'rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-gray-100 placeholder:text-gray-600 focus:border-blue-500/60 focus:outline-none';
const BUTTON =
  'rounded-md border border-white/10 px-2 py-1 text-xs text-gray-300 transition-colors hover:bg-white/5 hover:text-gray-100 disabled:opacity-50';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 漏斗：步骤由用户现填（逗号分隔的路径），所以单独发一次请求，
 * 不塞进 useServerAnalytics 的首屏 17 个请求里。
 */
export function FunnelPanel({ days }: { days: number }) {
  const [raw, setRaw] = useState('/,/about');
  const [steps, setSteps] = useState<FunnelStep[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    if (busy) return;
    const parsed = raw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (parsed.length < 2) {
      setError('漏斗至少要有两步，用逗号分隔，例如 /,/about');
      return;
    }

    setBusy(true);
    setError(null);
    void (async () => {
      try {
        const to = Date.now();
        setSteps(await fetchFunnel(parsed, { from: to - days * DAY_MS, to }));
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        setError(message === 'unauthorized' ? '登录状态失效，请重新登录' : `计算失败：${message}`);
      } finally {
        setBusy(false);
      }
    })();
  };

  const first = steps?.[0]?.value ?? 0;

  return (
    <Panel title="漏斗" hint="转化率相对第一步">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="/,/about,/blog"
          className={`${INPUT} min-w-[12rem] flex-1 font-mono`}
        />
        <button type="button" onClick={run} disabled={busy} className={BUTTON}>
          {busy ? '计算中…' : '计算'}
        </button>
      </div>

      {steps === null ? (
        <p className="text-xs text-gray-500">填好步骤后点「计算」，最多 8 步。</p>
      ) : steps.length === 0 ? (
        <p className="text-xs text-gray-500">该时间段内没有走过这条路径的会话。</p>
      ) : (
        <ol className="space-y-2">
          {steps.map((step) => (
            <li key={`${step.step}-${step.label}`}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="truncate text-gray-300">
                  <span className="mr-1 text-gray-600">{step.step + 1}.</span>
                  {step.label}
                </span>
                <span className="shrink-0 tabular-nums text-gray-400">
                  {formatNumber(step.value)}
                  <span className="ml-1 text-gray-600">{formatPercent(step.rate)}</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${first > 0 ? Math.max((step.value / first) * 100, 1) : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
      {error ? <p className="mt-2 text-[11px] text-red-300">{error}</p> : null}
    </Panel>
  );
}

/** 留存：cohort（按首次到访分组的会话）在后续每一周的回来人数 */
export function RetentionPanel({ retention }: { retention: RetentionReport }) {
  const weeks = retention.weeks;

  return (
    <Panel title="留存" hint={`cohort × 第 ${weeks} 周`}>
      {retention.cohorts.length === 0 ? (
        <p className="text-xs text-gray-500">该时间段内没有可用的 cohort 数据。</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-gray-500">
                <th className="pb-2 text-left font-normal">cohort</th>
                {Array.from({ length: weeks }, (_, index) => (
                  <th key={index} className="pb-2 text-right font-normal">
                    W{index}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-gray-300">
              {retention.cohorts.map((cohort) => (
                <tr key={cohort.cohort} className="border-t border-white/5">
                  <td className="whitespace-nowrap py-1.5 pr-2 text-gray-400">{cohort.cohort}</td>
                  {Array.from({ length: weeks }, (_, index) => (
                    <td key={index} className="py-1.5 text-right tabular-nums">
                      {cohort.values[index] ? formatNumber(cohort.values[index] ?? 0) : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

const pointColumns: CsvColumn<AnalyticsPoint>[] = [
  { key: 'x', title: '维度', get: (row) => row.x },
  { key: 'y', title: '数量', get: (row) => row.y },
];

/**
 * CSV 导出：导的是「看板当前这批数」。
 * 口径、窗口、排序在前端已经定了，让服务端重算一遍只会两边对不上。
 */
export function ExportPanel({ data }: { data: ServerAnalyticsData }) {
  const range = {
    from: new Date(data.range.from).toISOString(),
    to: new Date(data.range.to).toISOString(),
  };

  const save = (title: string, points: AnalyticsPoint[], prefix: string) => {
    downloadCsv(toCsv(points, pointColumns), csvFileName(`${prefix}-${title}`, range));
  };

  const saveSummary = () => {
    const rows = [
      { label: '访客', value: data.summary.visitors },
      { label: '浏览量', value: data.summary.pageviews },
      { label: '访问次数', value: data.summary.visits },
      { label: '跳出数', value: data.summary.bounces },
      { label: '跳出率', value: `${(data.summary.bouncerate * 100).toFixed(1)}%` },
      { label: '总时长(秒)', value: data.summary.totaltime },
    ];
    const content = toCsv(rows, [
      { key: 'label', title: '指标', get: (row) => row.label },
      { key: 'value', title: '数值', get: (row) => row.value },
    ]);
    downloadCsv(content, csvFileName('analytics-概览', range));
  };

  const buttons: Array<{ label: string; run: () => void }> = [
    { label: '概览', run: saveSummary },
    { label: '页面', run: () => save('页面', data.pages, 'analytics') },
    { label: '来源', run: () => save('来源', data.referrers, 'analytics') },
    { label: '渠道', run: () => save('渠道', data.channels, 'analytics') },
    { label: '入口页', run: () => save('入口页', data.entry, 'analytics') },
    { label: '退出页', run: () => save('退出页', data.exit, 'analytics') },
    { label: '事件', run: () => save('事件', data.events, 'analytics') },
    {
      label: '目标',
      run: () =>
        downloadCsv(
          toCsv(data.goals, [
            { key: 'name', title: '目标', get: (row) => row.name },
            { key: 'event', title: '事件', get: (row) => row.event },
            { key: 'conversions', title: '转化', get: (row) => row.conversions },
            { key: 'sessions', title: '会话', get: (row) => row.sessions },
            { key: 'visitors', title: '访客', get: (row) => row.visitors },
            { key: 'rate', title: '转化率', get: (row) => `${(row.rate * 100).toFixed(1)}%` },
          ]),
          csvFileName('analytics-目标', range),
        ),
    },
  ];

  return (
    <Panel title="导出" hint="CSV · 带 BOM，Excel 直开不乱码">
      <div className="flex flex-wrap gap-2">
        {buttons.map((button) => (
          <button key={button.label} type="button" onClick={button.run} className={BUTTON}>
            导出{button.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-gray-500">
        导出的是当前时间范围内、当前维度排序下的数据；时间窗外与未入库的实时请求不包含在内。
      </p>
    </Panel>
  );
}
