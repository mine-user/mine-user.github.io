"use client";

import { useState, useMemo, useEffect } from 'react';
import {
  getMetricSummary,
  getTimeSeries,
  getTopPages,
  getTopReferrers,
  getDeviceBreakdown,
  getBrowserBreakdown,
  clearData,
} from './lib/storage';

const RANGES = [
  { label: '24小时', days: 1 },
  { label: '7天', days: 7 },
  { label: '30天', days: 30 },
  { label: '90天', days: 90 },
] as const;

function formatNumber(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return n.toString();
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hours = Math.floor(mins / 60);
  return `${hours}h ${mins % 60}m`;
}

export default function AnalyticsDashboard() {
  const [rangeDays, setRangeDays] = useState<number>(30);
  const [refreshKey, setRefreshKey] = useState(0);

  // 页面挂载时放开 body 滚动，卸载时恢复原状（不影响其他页面）
  useEffect(() => {
    const originalHtmlOverflow = document.documentElement.style.overflow;
    const originalBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'auto';
    document.body.style.overflow = 'auto';
    return () => {
      document.documentElement.style.overflow = originalHtmlOverflow;
      document.body.style.overflow = originalBodyOverflow;
    };
  }, []);

  const metrics = useMemo(() => getMetricSummary(rangeDays), [rangeDays, refreshKey]);
  const timeSeries = useMemo(() => getTimeSeries(rangeDays), [rangeDays, refreshKey]);
  const topPages = useMemo(() => getTopPages(rangeDays), [rangeDays, refreshKey]);
  const topReferrers = useMemo(() => getTopReferrers(rangeDays), [rangeDays, refreshKey]);
  const devices = useMemo(() => getDeviceBreakdown(rangeDays), [rangeDays, refreshKey]);
  const browsers = useMemo(() => getBrowserBreakdown(rangeDays), [rangeDays, refreshKey]);

  const maxPageViews = Math.max(...timeSeries.map((p) => p.pageViews), 1);
  const maxVisitors = Math.max(...timeSeries.map((p) => p.visitors), 1);

  const handleClear = () => {
    if (confirm('确定要清除所有统计数据吗？此操作不可恢复。')) {
      clearData();
      setRefreshKey((k) => k + 1);
    }
  };

  return (
    <div className="analytics-root min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <h1 className="text-xl font-semibold">Mine Analytics</h1>
            <span className="text-sm text-gray-500 dark:text-gray-400">zhang-wentao.tech</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setRefreshKey((k) => k + 1)}
              className="px-3 py-1.5 text-sm rounded-md bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            >
              刷新
            </button>
            <button
              onClick={handleClear}
              className="px-3 py-1.5 text-sm rounded-md bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors"
            >
              清除数据
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6">
        {/* Date Range Picker */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex gap-1 bg-white dark:bg-gray-800 rounded-lg p-1 border border-gray-200 dark:border-gray-700">
            {RANGES.map((r) => (
              <button
                key={r.days}
                onClick={() => setRangeDays(r.days)}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                  rangeDays === r.days
                    ? 'bg-blue-500 text-white'
                    : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Metrics Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
          <MetricCard label="访客数" value={formatNumber(metrics.visitors)} />
          <MetricCard label="访问次数" value={formatNumber(metrics.visits)} />
          <MetricCard label="页面浏览" value={formatNumber(metrics.pageViews)} />
          <MetricCard label="跳出率" value={`${metrics.bounceRate}%`} />
          <MetricCard label="平均时长" value={formatDuration(metrics.avgDuration)} />
        </div>

        {/* Chart */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-medium">流量趋势</h2>
            <div className="flex items-center gap-4 text-sm text-gray-500">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 bg-blue-500 rounded-sm"></span>
                访客
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 bg-blue-300 dark:bg-blue-400/50 rounded-sm"></span>
                页面浏览
              </span>
            </div>
          </div>
          <div className="h-64 flex items-end gap-1">
            {timeSeries.map((point, i) => (
              <div key={point.date} className="flex-1 flex flex-col items-center gap-1 group">
                <div className="w-full flex flex-col justify-end h-56 gap-0.5">
                  <div
                    className="w-full bg-blue-300 dark:bg-blue-400/40 rounded-t transition-all group-hover:opacity-80"
                    style={{ height: `${(point.pageViews / maxPageViews) * 60}%` }}
                    title={`${point.date}: ${point.pageViews} 次浏览`}
                  />
                  <div
                    className="w-full bg-blue-500 rounded-t transition-all group-hover:opacity-80"
                    style={{ height: `${(point.visitors / maxVisitors) * 40}%` }}
                    title={`${point.date}: ${point.visitors} 访客`}
                  />
                </div>
                {i % Math.ceil(timeSeries.length / 10) === 0 && (
                  <span className="text-xs text-gray-400 dark:text-gray-500">
                    {new Date(point.date).getDate()}/{new Date(point.date).getMonth() + 1}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Grid */}
        <div className="grid md:grid-cols-2 gap-6 mb-6">
          {/* Top Pages */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
            <h2 className="font-medium mb-4">热门页面</h2>
            <div className="space-y-3">
              {topPages.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">暂无数据</p>
              )}
              {topPages.map((page) => (
                <div key={page.path} className="flex items-center justify-between text-sm">
                  <span className="text-gray-700 dark:text-gray-300 truncate max-w-[60%]">{page.path}</span>
                  <div className="flex items-center gap-3">
                    <div className="w-24 h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full"
                        style={{ width: `${(page.pageViews / (topPages[0]?.pageViews || 1)) * 100}%` }}
                      />
                    </div>
                    <span className="text-gray-600 dark:text-gray-400 w-12 text-right">{formatNumber(page.pageViews)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top Referrers */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
            <h2 className="font-medium mb-4">来源网站</h2>
            <div className="space-y-3">
              {topReferrers.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">暂无数据</p>
              )}
              {topReferrers.map((ref) => (
                <div key={ref.referrer} className="flex items-center justify-between text-sm">
                  <span className="text-gray-700 dark:text-gray-300 truncate max-w-[60%]">{ref.referrer}</span>
                  <div className="flex items-center gap-3">
                    <div className="w-24 h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-green-500 rounded-full"
                        style={{ width: `${(ref.visitors / (topReferrers[0]?.visitors || 1)) * 100}%` }}
                      />
                    </div>
                    <span className="text-gray-600 dark:text-gray-400 w-12 text-right">{formatNumber(ref.visitors)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Devices & Browsers */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Devices */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
            <h2 className="font-medium mb-4">设备类型</h2>
            <div className="space-y-3">
              {devices.map((d) => (
                <div key={d.type} className="flex items-center justify-between text-sm">
                  <span className="capitalize text-gray-700 dark:text-gray-300">{d.type === 'desktop' ? '桌面' : d.type === 'mobile' ? '移动' : '平板'}</span>
                  <span className="text-gray-600 dark:text-gray-400">{d.count}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Browsers */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
            <h2 className="font-medium mb-4">浏览器</h2>
            <div className="space-y-3">
              {browsers.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">暂无数据</p>
              )}
              {browsers.map((b) => (
                <div key={b.browser} className="flex items-center justify-between text-sm">
                  <span className="text-gray-700 dark:text-gray-300">{b.browser}</span>
                  <span className="text-gray-600 dark:text-gray-400">{b.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer note */}
        <p className="text-xs text-gray-400 dark:text-gray-500 text-center mt-8 pb-6">
          数据存储在本地浏览器中 · 类似 Umami 的隐私优先统计 · {new Date().toLocaleDateString('zh-CN')}
        </p>
      </main>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{label}</p>
      <p className="text-2xl font-semibold">{value}</p>
    </div>
  );
}
