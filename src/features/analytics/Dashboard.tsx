"use client";

import { useState, useEffect, useMemo } from 'react';
import {
  getMetricSummary,
  getTimeSeries,
  getTopPages,
  getTopReferrers,
  getDeviceBreakdown,
  getBrowserBreakdown,
  clearData,
} from './lib/storage';
import type { MetricSummary, TimeSeriesPoint, TopPage, TopReferrer, DeviceBreakdown, BrowserBreakdown } from './lib/types';

const RANGES = [
  { label: '24小时', days: 1 },
  { label: '7天', days: 7 },
  { label: '30天', days: 30 },
  { label: '90天', days: 90 },
] as const;

const EMPTY_METRICS: MetricSummary = {
  visitors: 0,
  visits: 0,
  pageViews: 0,
  bounceRate: 0,
  avgDuration: 0,
};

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
  const [mounted, setMounted] = useState(false);

  // 数据状态：SSR 时全部为空，挂载后再填充，避免 hydration 不匹配
  const [metrics, setMetrics] = useState<MetricSummary>(EMPTY_METRICS);
  const [timeSeries, setTimeSeries] = useState<TimeSeriesPoint[]>([]);
  const [topPages, setTopPages] = useState<TopPage[]>([]);
  const [topReferrers, setTopReferrers] = useState<TopReferrer[]>([]);
  const [devices, setDevices] = useState<DeviceBreakdown[]>([]);
  const [browsers, setBrowsers] = useState<BrowserBreakdown[]>([]);
  const [todayStr, setTodayStr] = useState('');

  // 1) PWA 布局修复：进入时放开全局 overflow/height 锁死，离开时还原
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    const backup = {
      htmlOverflow: html.style.overflow,
      htmlHeight: html.style.height,
      bodyOverflow: body.style.overflow,
      bodyHeight: body.style.height,
      bodyMinHeight: body.style.minHeight,
      bodyFlex: body.style.flex,
      bodyUserSelect: body.style.userSelect,
    };

    html.style.overflow = 'auto';
    html.style.height = 'auto';
    body.style.overflow = 'auto';
    body.style.height = 'auto';
    body.style.minHeight = 'auto';
    body.style.flex = 'none';
    body.style.userSelect = 'text';

    window.scrollTo(0, 0);

    return () => {
      html.style.overflow = backup.htmlOverflow;
      html.style.height = backup.htmlHeight;
      body.style.overflow = backup.bodyOverflow;
      body.style.height = backup.bodyHeight;
      body.style.minHeight = backup.bodyMinHeight;
      body.style.flex = backup.bodyFlex;
      body.style.userSelect = backup.bodyUserSelect;
    };
  }, []);

  // 2) 挂载后才从 localStorage 读数据，保证 SSR/客户端 HTML 一致
  useEffect(() => {
    setMounted(true);
    setTodayStr(new Date().toLocaleDateString('zh-CN'));
  }, []);

  useEffect(() => {
    if (!mounted) return;
    setMetrics(getMetricSummary(rangeDays));
    setTimeSeries(getTimeSeries(rangeDays));
    setTopPages(getTopPages(rangeDays));
    setTopReferrers(getTopReferrers(rangeDays));
    setDevices(getDeviceBreakdown(rangeDays));
    setBrowsers(getBrowserBreakdown(rangeDays));
  }, [mounted, rangeDays, refreshKey]);

  const maxPageViews = Math.max(...timeSeries.map((p) => p.pageViews), 1);
  const maxVisitors = Math.max(...timeSeries.map((p) => p.visitors), 1);

  const handleClear = () => {
    if (confirm('确定要清除所有统计数据吗？此操作不可恢复。')) {
      clearData();
      setRefreshKey((k) => k + 1);
    }
  };

  return (
    <div
      className="analytics-root min-h-screen w-full bg-[#15161a] text-gray-100"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        userSelect: 'text',
      }}
    >
      <header className="bg-[#1e2025] border-b border-white/10 px-6 py-4 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <h1 className="text-xl font-semibold">Mine Analytics</h1>
            <span className="text-sm text-gray-500 hidden sm:inline">zhang-wentao.tech</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setRefreshKey((k) => k + 1)}
              className="px-3 py-1.5 text-sm rounded-md bg-white/10 hover:bg-white/15 transition-colors"
            >
              刷新
            </button>
            <button
              onClick={handleClear}
              className="px-3 py-1.5 text-sm rounded-md bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors"
            >
              清除数据
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex gap-1 bg-[#1e2025] rounded-lg p-1 border border-white/10">
            {RANGES.map((r) => (
              <button
                key={r.days}
                onClick={() => setRangeDays(r.days)}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                  rangeDays === r.days
                    ? 'bg-blue-500 text-white'
                    : 'text-gray-400 hover:bg-white/5'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mb-6">
          <MetricCard label="访客数" value={formatNumber(metrics.visitors)} />
          <MetricCard label="访问次数" value={formatNumber(metrics.visits)} />
          <MetricCard label="页面浏览" value={formatNumber(metrics.pageViews)} />
          <MetricCard label="跳出率" value={`${metrics.bounceRate}%`} />
          <MetricCard label="平均时长" value={formatDuration(metrics.avgDuration)} />
        </div>

        <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-medium">流量趋势</h2>
            <div className="flex items-center gap-4 text-sm text-gray-400">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 bg-blue-500 rounded-sm"></span>
                访客
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 bg-blue-400/50 rounded-sm"></span>
                页面浏览
              </span>
            </div>
          </div>
          <div className="h-56 sm:h-64 flex items-end gap-0.5 sm:gap-1 overflow-x-auto">
            {timeSeries.map((point, i) => (
              <div key={point.date} className="flex-1 min-w-[1.5rem] flex flex-col items-center gap-1 group">
                <div className="w-full flex flex-col justify-end h-48 sm:h-56 gap-0.5">
                  <div
                    className="w-full bg-blue-400/40 rounded-t transition-all group-hover:opacity-80"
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
                  <span className="text-xs text-gray-500">
                    {new Date(point.date).getDate()}/{new Date(point.date).getMonth() + 1}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 sm:gap-6 mb-6">
          <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6">
            <h2 className="font-medium mb-4">热门页面</h2>
            <div className="space-y-3">
              {topPages.length === 0 && (
                <p className="text-sm text-gray-500 text-center py-8">{mounted ? '暂无数据' : '加载中…'}</p>
              )}
              {topPages.map((page) => (
                <div key={page.path} className="flex items-center justify-between text-sm">
                  <span className="text-gray-300 truncate max-w-[55%]">{page.path}</span>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <div className="w-16 sm:w-24 h-2 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full"
                        style={{ width: `${(page.pageViews / (topPages[0]?.pageViews || 1)) * 100}%` }}
                      />
                    </div>
                    <span className="text-gray-400 w-10 sm:w-12 text-right">{formatNumber(page.pageViews)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6">
            <h2 className="font-medium mb-4">来源网站</h2>
            <div className="space-y-3">
              {topReferrers.length === 0 && (
                <p className="text-sm text-gray-500 text-center py-8">{mounted ? '暂无数据' : '加载中…'}</p>
              )}
              {topReferrers.map((ref) => (
                <div key={ref.referrer} className="flex items-center justify-between text-sm">
                  <span className="text-gray-300 truncate max-w-[55%]">{ref.referrer}</span>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <div className="w-16 sm:w-24 h-2 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-green-500 rounded-full"
                        style={{ width: `${(ref.visitors / (topReferrers[0]?.visitors || 1)) * 100}%` }}
                      />
                    </div>
                    <span className="text-gray-400 w-10 sm:w-12 text-right">{formatNumber(ref.visitors)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 sm:gap-6">
          <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6">
            <h2 className="font-medium mb-4">设备类型</h2>
            <div className="space-y-3">
              {devices.map((d) => (
                <div key={d.type} className="flex items-center justify-between text-sm">
                  <span className="text-gray-300">{d.type === 'desktop' ? '桌面' : d.type === 'mobile' ? '移动' : '平板'}</span>
                  <span className="text-gray-400">{d.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6">
            <h2 className="font-medium mb-4">浏览器</h2>
            <div className="space-y-3">
              {browsers.length === 0 && (
                <p className="text-sm text-gray-500 text-center py-8">{mounted ? '暂无数据' : '加载中…'}</p>
              )}
              {browsers.map((b) => (
                <div key={b.browser} className="flex items-center justify-between text-sm">
                  <span className="text-gray-300">{b.browser}</span>
                  <span className="text-gray-400">{b.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <p className="text-xs text-gray-500 text-center mt-8 pb-6">
          数据存储在本地浏览器 · 类 Umami 隐私优先统计 {todayStr && `· ${todayStr}`}
        </p>
      </div>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#1e2025] rounded-xl border border-white/10 p-3 sm:p-4">
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className="text-xl sm:text-2xl font-semibold">{value}</p>
    </div>
  );
}
