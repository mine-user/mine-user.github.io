"use client";

import { useState, useEffect, useRef } from 'react';
import {
  getMetricSummary,
  getComparison,
  getTimeSeries,
  getRealtimeSeries,
  getTopPages,
  getTopReferrers,
  getDeviceBreakdown,
  getBrowserBreakdown,
  getOsBreakdown,
  getScreenBreakdown,
  getLanguageBreakdown,
  getUtmSources,
  getUtmMediums,
  getUtmCampaigns,
  getEvents,
  getSessions,
  getWeekdayHeatmap,
  getVitalsSummary,
  getErrorSummary,
  getAnnotations,
  addAnnotation,
  removeAnnotation,
  exportData,
  importData,
  clearData,
} from './lib/storage';
import type {
  MetricSummary,
  MetricComparison,
  TimeSeriesPoint,
  RealtimePoint,
  TopPage,
  TopReferrer,
  DeviceBreakdown,
  BrowserBreakdown,
  OsBreakdown,
  ScreenBreakdown,
  LanguageBreakdown,
  UtmSourceBreakdown,
  UtmMediumBreakdown,
  UtmCampaignBreakdown,
  EventSummary,
  SessionRecord,
  WeekdayHeatmap,
  VitalSummary,
  ErrorSummary,
  Annotation,
} from './lib/types';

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
  currentVisitors: 0,
};

const EMPTY_COMPARISON: MetricComparison = {
  visitors: 0,
  pageViews: 0,
  visits: 0,
  bounceRate: 0,
  avgDuration: 0,
};

type TabKey = 'overview' | 'realtime' | 'utm' | 'events' | 'sessions' | 'devices' | 'vitals' | 'errors' | 'settings';

const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: 'overview', label: '概览', icon: '📊' },
  { key: 'realtime', label: '实时', icon: '⚡' },
  { key: 'utm', label: 'UTM', icon: '🎯' },
  { key: 'events', label: '事件', icon: '🔔' },
  { key: 'sessions', label: '会话', icon: '👥' },
  { key: 'devices', label: '技术', icon: '💻' },
  { key: 'vitals', label: '性能', icon: '⚙️' },
  { key: 'errors', label: '错误', icon: '🐛' },
  { key: 'settings', label: '设置', icon: '⚙️' },
];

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

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

function TrendBadge({ value, invert = false }: { value: number; invert?: boolean }) {
  const isUp = value >= 0;
  const good = invert ? !isUp : isUp;
  const color = good ? 'text-green-400' : 'text-red-400';
  const arrow = isUp ? '↑' : '↓';
  return (
    <span className={`text-xs ${color}`}>
      {arrow} {Math.abs(value)}%
    </span>
  );
}

export default function AnalyticsDashboard() {
  const [rangeDays, setRangeDays] = useState<number>(30);
  const [refreshKey, setRefreshKey] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [newNote, setNewNote] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [metrics, setMetrics] = useState<MetricSummary>(EMPTY_METRICS);
  const [comparison, setComparison] = useState<MetricComparison>(EMPTY_COMPARISON);
  const [timeSeries, setTimeSeries] = useState<TimeSeriesPoint[]>([]);
  const [realtime, setRealtime] = useState<RealtimePoint[]>([]);
  const [topPages, setTopPages] = useState<TopPage[]>([]);
  const [topReferrers, setTopReferrers] = useState<TopReferrer[]>([]);
  const [devices, setDevices] = useState<DeviceBreakdown[]>([]);
  const [browsers, setBrowsers] = useState<BrowserBreakdown[]>([]);
  const [osList, setOsList] = useState<OsBreakdown[]>([]);
  const [screens, setScreens] = useState<ScreenBreakdown[]>([]);
  const [languages, setLanguages] = useState<LanguageBreakdown[]>([]);
  const [utmSources, setUtmSources] = useState<UtmSourceBreakdown[]>([]);
  const [utmMediums, setUtmMediums] = useState<UtmMediumBreakdown[]>([]);
  const [utmCampaigns, setUtmCampaigns] = useState<UtmCampaignBreakdown[]>([]);
  const [eventList, setEventList] = useState<EventSummary[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [heatmap, setHeatmap] = useState<WeekdayHeatmap[]>([]);
  const [vitals, setVitals] = useState<VitalSummary[]>([]);
  const [errors, setErrors] = useState<ErrorSummary[]>([]);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [todayStr, setTodayStr] = useState('');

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

  useEffect(() => {
    setMounted(true);
    setTodayStr(new Date().toLocaleDateString('zh-CN'));
  }, []);

  useEffect(() => {
    if (!mounted) return;
    setMetrics(getMetricSummary(rangeDays));
    setComparison(getComparison(rangeDays));
    setTimeSeries(getTimeSeries(rangeDays));
    setRealtime(getRealtimeSeries(30));
    setTopPages(getTopPages(rangeDays));
    setTopReferrers(getTopReferrers(rangeDays));
    setDevices(getDeviceBreakdown(rangeDays));
    setBrowsers(getBrowserBreakdown(rangeDays));
    setOsList(getOsBreakdown(rangeDays));
    setScreens(getScreenBreakdown(rangeDays));
    setLanguages(getLanguageBreakdown(rangeDays));
    setUtmSources(getUtmSources(rangeDays));
    setUtmMediums(getUtmMediums(rangeDays));
    setUtmCampaigns(getUtmCampaigns(rangeDays));
    setEventList(getEvents(rangeDays));
    setSessions(getSessions(rangeDays));
    setHeatmap(getWeekdayHeatmap(rangeDays));
    setVitals(getVitalsSummary(rangeDays));
    setErrors(getErrorSummary(rangeDays));
    setAnnotations(getAnnotations());
  }, [mounted, rangeDays, refreshKey]);

  const maxPageViews = Math.max(...timeSeries.map((p) => p.pageViews), 1);
  const maxVisitors = Math.max(...timeSeries.map((p) => p.visitors), 1);
  const maxHeatCount = Math.max(...heatmap.map((h) => h.count), 1);

  const handleClear = () => {
    if (confirm('确定要清除所有统计数据吗？此操作不可恢复。')) {
      clearData();
      setRefreshKey((k) => k + 1);
    }
  };

  const handleAddNote = () => {
    if (!newNote.trim()) return;
    addAnnotation(newNote.trim());
    setNewNote('');
    setRefreshKey((k) => k + 1);
  };

  const handleRemoveNote = (id: string) => {
    removeAnnotation(id);
    setRefreshKey((k) => k + 1);
  };

  const handleExport = () => {
    const json = exportData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analytics-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      if (importData(text)) {
        alert('数据导入成功');
        setRefreshKey((k) => k + 1);
      } else {
        alert('导入失败：文件格式不正确');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="min-h-screen w-full bg-[#15161a] text-gray-100 flex"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        userSelect: 'text',
      }}
    >
      {/* Sidebar */}
      <aside className="w-16 sm:w-56 bg-[#1e2025] border-r border-white/10 flex flex-col py-4 shrink-0">
        <div className="px-3 mb-6 hidden sm:block">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-blue-500 rounded-lg"></div>
            <span className="font-semibold text-sm">Mine Analytics</span>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-2">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
                activeTab === tab.key
                  ? 'bg-blue-500/20 text-blue-400'
                  : 'text-gray-400 hover:bg-white/5'
              }`}
            >
              <span className="text-base">{tab.icon}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </nav>
        <div className="px-2 mt-4 space-y-1">
          <button
            onClick={handleExport}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-400 hover:bg-white/5"
          >
            <span>⬇️</span>
            <span className="hidden sm:inline">导出数据</span>
          </button>
          <button
            onClick={handleImportClick}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-400 hover:bg-white/5"
          >
            <span>⬆️</span>
            <span className="hidden sm:inline">导入数据</span>
          </button>
          <button
            onClick={handleClear}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-red-400 hover:bg-red-500/10"
          >
            <span>🗑</span>
            <span className="hidden sm:inline">清除数据</span>
          </button>
        </div>
      </aside>

      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Main content */}
      <div className="flex-1 min-w-0">
        <header className="bg-[#1e2025]/80 backdrop-blur border-b border-white/10 px-4 sm:px-6 py-3 sticky top-0 z-10">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <h1 className="text-lg font-semibold">{TABS.find((t) => t.key === activeTab)?.label}</h1>
              {metrics.currentVisitors > 0 && (
                <span className="flex items-center gap-1.5 text-xs bg-green-500/15 text-green-400 px-2 py-1 rounded-full">
                  <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span>
                  {metrics.currentVisitors} 在线
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="flex gap-1 bg-[#15161a] rounded-lg p-1 border border-white/10">
                {RANGES.map((r) => (
                  <button
                    key={r.days}
                    onClick={() => setRangeDays(r.days)}
                    className={`px-2.5 sm:px-3 py-1 text-xs sm:text-sm rounded-md transition-colors ${
                      rangeDays === r.days
                        ? 'bg-blue-500 text-white'
                        : 'text-gray-400 hover:bg-white/5'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setRefreshKey((k) => k + 1)}
                className="px-3 py-1.5 text-sm rounded-md bg-white/10 hover:bg-white/15 transition-colors"
              >
                刷新
              </button>
            </div>
          </div>
        </header>

        <div className="p-4 sm:p-6">
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 mb-6">
                <MetricCard label="在线" value={metrics.currentVisitors.toString()} highlight="green" />
                <MetricCard label="访客数" value={formatNumber(metrics.visitors)} trend={<TrendBadge value={comparison.visitors} />} />
                <MetricCard label="访问次数" value={formatNumber(metrics.visits)} trend={<TrendBadge value={comparison.visits} />} />
                <MetricCard label="页面浏览" value={formatNumber(metrics.pageViews)} trend={<TrendBadge value={comparison.pageViews} />} />
                <MetricCard label="跳出率" value={`${metrics.bounceRate}%`} trend={<TrendBadge value={comparison.bounceRate} invert />} />
                <MetricCard label="平均时长" value={formatDuration(metrics.avgDuration)} trend={<TrendBadge value={comparison.avgDuration} />} />
              </div>

              <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6 mb-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-medium">流量趋势</h2>
                  <div className="flex items-center gap-4 text-sm text-gray-400">
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 bg-blue-500 rounded-sm"></span>访客
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 bg-blue-400/40 rounded-sm"></span>页面浏览
                    </span>
                  </div>
                </div>
                <div className="h-56 sm:h-64 flex items-end gap-0.5 sm:gap-1 overflow-x-auto">
                  {timeSeries.map((point, i) => (
                    <div key={point.date} className="flex-1 min-w-[1.5rem] flex flex-col items-center gap-1 group">
                      <div className="w-full flex flex-col justify-end h-48 sm:h-56 gap-0.5">
                        <div
                          className="w-full bg-blue-400/40 rounded-t"
                          style={{ height: `${(point.pageViews / maxPageViews) * 60}%` }}
                        />
                        <div
                          className="w-full bg-blue-500 rounded-t"
                          style={{ height: `${(point.visitors / maxVisitors) * 40}%` }}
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

              <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6 mb-6">
                <h2 className="font-medium mb-4">注释（标记部署/活动/事件）</h2>
                <div className="flex gap-2 mb-4">
                  <input
                    type="text"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddNote()}
                    placeholder="输入注释内容，如：v2.0 上线"
                    className="flex-1 bg-[#15161a] border border-white/10 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500/50"
                  />
                  <button
                    onClick={handleAddNote}
                    className="px-4 py-2 bg-blue-500 rounded-lg text-sm hover:bg-blue-600 transition-colors"
                  >
                    添加
                  </button>
                </div>
                {annotations.length > 0 && (
                  <div className="space-y-2">
                    {annotations.map((a) => (
                      <div key={a.id} className="flex items-center justify-between text-sm bg-white/5 rounded-lg px-3 py-2">
                        <div>
                          <span className="text-gray-300">{a.note}</span>
                          <span className="text-gray-500 ml-2 text-xs">{a.date}</span>
                        </div>
                        <button
                          onClick={() => handleRemoveNote(a.id)}
                          className="text-gray-500 hover:text-red-400 transition-colors"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6 mb-6">
                <h2 className="font-medium mb-4">活跃热力图（周 × 小时）</h2>
                <div className="overflow-x-auto">
                  <div className="flex gap-1 min-w-[600px]">
                    <div className="flex flex-col gap-1 mr-2">
                      <span className="text-xs text-gray-500 h-6"></span>
                      {['一', '二', '三', '四', '五', '六', '日'].map((d) => (
                        <span key={d} className="text-xs text-gray-500 h-6 flex items-center">{d}</span>
                      ))}
                    </div>
                    {Array.from({ length: 24 }).map((_, h) => (
                      <div key={h} className="flex flex-col gap-1 flex-1">
                        <span className="text-[10px] text-gray-500 h-6 text-center">{h % 3 === 0 ? h : ''}</span>
                        {[1, 2, 3, 4, 5, 6, 0].map((dayIdx) => {
                          const cell = heatmap[dayIdx * 24 + h];
                          const opacity = cell ? cell.count / maxHeatCount : 0;
                          return (
                            <div
                              key={dayIdx}
                              className="h-6 rounded-sm bg-blue-500"
                              style={{ opacity: Math.max(opacity, 0.05) }}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4 sm:gap-6 mb-6">
                <Panel title="热门页面（含停留时长）">
                  {topPages.length === 0 && <EmptyRow mounted={mounted} />}
                  {topPages.map((page) => (
                    <div key={page.path} className="space-y-1">
                      <Row
                        label={page.path}
                        value={formatNumber(page.pageViews)}
                        bar={(page.pageViews / (topPages[0]?.pageViews || 1)) * 100}
                      />
                      <p className="text-xs text-gray-500 pl-1">平均停留: {formatDuration(page.avgDuration)} · 访客: {formatNumber(page.visitors)}</p>
                    </div>
                  ))}
                </Panel>
                <Panel title="来源网站">
                  {topReferrers.length === 0 && <EmptyRow mounted={mounted} />}
                  {topReferrers.map((ref) => (
                    <Row key={ref.referrer} label={ref.referrer} value={formatNumber(ref.pageViews)} bar={(ref.pageViews / (topReferrers[0]?.pageViews || 1)) * 100} barColor="bg-green-500" />
                  ))}
                </Panel>
              </div>
            </>
          )}

          {activeTab === 'realtime' && (
            <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-medium">最近 30 分钟实时流量</h2>
                <span className="text-sm text-green-400">当前 {metrics.currentVisitors} 人在线</span>
              </div>
              <div className="h-64 flex items-end gap-1">
                {realtime.map((point, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                    <div className="w-full flex flex-col justify-end h-56 gap-0.5">
                      <div
                        className="w-full bg-green-400/40 rounded-t"
                        style={{ height: `${(point.pageViews / Math.max(...realtime.map((r) => r.pageViews), 1)) * 60}%` }}
                      />
                      <div
                        className="w-full bg-green-500 rounded-t"
                        style={{ height: `${(point.visitors / Math.max(...realtime.map((r) => r.visitors), 1)) * 40}%` }}
                      />
                    </div>
                    {i % 5 === 0 && <span className="text-xs text-gray-500">{point.minute}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'utm' && (
            <div className="grid md:grid-cols-3 gap-4 sm:gap-6">
              <Panel title="UTM 来源">
                {utmSources.length === 0 && <EmptyRow mounted={mounted} />}
                {utmSources.map((u) => (
                  <Row key={u.source} label={u.source} value={formatNumber(u.pageViews)} bar={(u.pageViews / (utmSources[0]?.pageViews || 1)) * 100} />
                ))}
              </Panel>
              <Panel title="UTM 媒介">
                {utmMediums.length === 0 && <EmptyRow mounted={mounted} />}
                {utmMediums.map((u) => (
                  <Row key={u.medium} label={u.medium} value={u.visitors.toString()} bar={(u.visitors / (utmMediums[0]?.visitors || 1)) * 100} barColor="bg-purple-500" />
                ))}
              </Panel>
              <Panel title="UTM 活动">
                {utmCampaigns.length === 0 && <EmptyRow mounted={mounted} />}
                {utmCampaigns.map((u) => (
                  <Row key={u.campaign} label={u.campaign} value={u.visitors.toString()} bar={(u.visitors / (utmCampaigns[0]?.visitors || 1)) * 100} barColor="bg-orange-500" />
                ))}
              </Panel>
            </div>
          )}

          {activeTab === 'events' && (
            <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6">
              <h2 className="font-medium mb-4">自定义事件</h2>
              {eventList.length === 0 && <EmptyRow mounted={mounted} />}
              <div className="space-y-3">
                {eventList.map((e) => (
                  <div key={e.name} className="flex items-center justify-between text-sm">
                    <span className="text-gray-300">{e.name}</span>
                    <span className="text-gray-400 bg-white/5 px-2 py-1 rounded">{e.count} 次</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-6">
                埋点方式: <code className="bg-white/5 px-1 rounded">trackEvent('事件名', {`{`} key: value {`}`})</code>
              </p>
            </div>
          )}

          {activeTab === 'sessions' && (
            <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6">
              <h2 className="font-medium mb-4">最近会话</h2>
              {sessions.length === 0 && <EmptyRow mounted={mounted} />}
              <div className="space-y-3">
                {sessions.map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-sm py-2 border-b border-white/5">
                    <div className="min-w-0">
                      <p className="text-gray-200 truncate">{s.path}</p>
                      <p className="text-xs text-gray-500 truncate">{s.referrer} · {s.browser} · {s.os} · {s.device}</p>
                    </div>
                    <div className="text-right shrink-0 ml-4">
                      <p className="text-gray-400">{formatTime(s.startTime)}</p>
                      <p className="text-xs text-gray-500">{s.pageCount} 页 · {formatDuration(Math.round((s.endTime - s.startTime) / 1000))}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'devices' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              <Panel title="设备类型">
                {devices.map((d) => (
                  <Row key={d.type} label={d.type === 'desktop' ? '桌面' : d.type === 'mobile' ? '移动' : '平板'} value={d.count.toString()} bar={(d.count / Math.max(...devices.map((x) => x.count), 1)) * 100} />
                ))}
              </Panel>
              <Panel title="浏览器">
                {browsers.length === 0 && <EmptyRow mounted={mounted} />}
                {browsers.map((b) => (
                  <Row key={b.browser} label={b.browser} value={b.count.toString()} bar={(b.count / (browsers[0]?.count || 1)) * 100} barColor="bg-cyan-500" />
                ))}
              </Panel>
              <Panel title="操作系统">
                {osList.length === 0 && <EmptyRow mounted={mounted} />}
                {osList.map((o) => (
                  <Row key={o.os} label={o.os} value={o.count.toString()} bar={(o.count / (osList[0]?.count || 1)) * 100} barColor="bg-indigo-500" />
                ))}
              </Panel>
              <Panel title="屏幕分辨率">
                {screens.length === 0 && <EmptyRow mounted={mounted} />}
                {screens.map((s) => (
                  <Row key={s.resolution} label={s.resolution} value={s.count.toString()} bar={(s.count / (screens[0]?.count || 1)) * 100} barColor="bg-teal-500" />
                ))}
              </Panel>
              <Panel title="语言">
                {languages.length === 0 && <EmptyRow mounted={mounted} />}
                {languages.map((l) => (
                  <Row key={l.language} label={l.language} value={l.count.toString()} bar={(l.count / (languages[0]?.count || 1)) * 100} barColor="bg-pink-500" />
                ))}
              </Panel>
            </div>
          )}

          {activeTab === 'vitals' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {vitals.map((v) => (
                <div key={v.name} className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6">
                  <h3 className="font-medium text-lg mb-2">{v.name}</h3>
                  <p className="text-xs text-gray-500 mb-4">{vitalDescription(v.name)}</p>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-400">平均值</span>
                      <span className="font-mono">{formatVital(v.name, v.avg)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-400">P75</span>
                      <span className="font-mono">{formatVital(v.name, v.p75)}</span>
                    </div>
                  </div>
                  {v.p75 > 0 && (
                    <div className="mt-3 h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${vitalColor(v.name, v.p75)}`}
                        style={{ width: `${Math.min((v.p75 / vitalThreshold(v.name)) * 100, 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {activeTab === 'errors' && (
            <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6">
              <h2 className="font-medium mb-4">浏览器错误追踪</h2>
              {errors.length === 0 && <EmptyRow mounted={mounted} />}
              <div className="space-y-3">
                {errors.map((e) => (
                  <div key={e.message} className="bg-red-500/5 border border-red-500/20 rounded-lg p-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-red-400 text-sm font-mono truncate">{e.message}</span>
                      <span className="text-xs text-gray-500 ml-4 shrink-0">{e.count} 次</span>
                    </div>
                    <p className="text-xs text-gray-500">最后发生: {new Date(e.lastSeen).toLocaleString('zh-CN')}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6 max-w-2xl">
              <h2 className="font-medium mb-6">数据管理</h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-white/5 rounded-lg">
                  <div>
                    <p className="text-sm font-medium">导出数据备份</p>
                    <p className="text-xs text-gray-500 mt-1">将所有统计数据下载为 JSON 文件</p>
                  </div>
                  <button onClick={handleExport} className="px-4 py-2 bg-blue-500 rounded-lg text-sm hover:bg-blue-600">
                    导出
                  </button>
                </div>
                <div className="flex items-center justify-between p-4 bg-white/5 rounded-lg">
                  <div>
                    <p className="text-sm font-medium">导入数据</p>
                    <p className="text-xs text-gray-500 mt-1">从 JSON 备份文件恢复数据</p>
                  </div>
                  <button onClick={handleImportClick} className="px-4 py-2 bg-white/10 rounded-lg text-sm hover:bg-white/15">
                    选择文件
                  </button>
                </div>
                <div className="flex items-center justify-between p-4 bg-red-500/5 border border-red-500/20 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-red-400">清除所有数据</p>
                    <p className="text-xs text-gray-500 mt-1">删除本地存储的所有统计数据（不可恢复）</p>
                  </div>
                  <button onClick={handleClear} className="px-4 py-2 bg-red-500/20 text-red-400 rounded-lg text-sm hover:bg-red-500/30">
                    清除
                  </button>
                </div>
                <div className="p-4 bg-white/5 rounded-lg">
                  <p className="text-sm font-medium mb-2">关于</p>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    Mine Analytics 是一个类 Umami 的隐私优先网站统计工具。所有数据仅存储在您的浏览器本地（localStorage），不会发送到任何服务器。<br/>
                    当前版本: 1.0 · 9 个标签页 · 纯前端实现
                  </p>
                </div>
              </div>
            </div>
          )}

          <p className="text-xs text-gray-500 text-center mt-8 pb-4">
            数据存储在本地浏览器 · 类 Umami 隐私优先统计 {todayStr && `· ${todayStr}`}
          </p>
        </div>
      </div>
    </div>
  );
}

function vitalDescription(name: string): string {
  switch (name) {
    case 'LCP': return '最大内容绘制（页面主内容加载时间）';
    case 'CLS': return '累积布局偏移（视觉稳定性）';
    case 'INP': return '交互到下一次绘制（响应性）';
    case 'FCP': return '首次内容绘制';
    case 'TTFB': return '首字节时间';
    default: return '';
  }
}

function formatVital(name: string, value: number): string {
  if (value === 0) return '-';
  if (name === 'CLS') return value.toFixed(3);
  return `${Math.round(value)}ms`;
}

function vitalThreshold(name: string): number {
  switch (name) {
    case 'LCP': return 4000;
    case 'CLS': return 0.25;
    case 'INP': return 500;
    case 'FCP': return 3000;
    case 'TTFB': return 600;
    default: return 1000;
  }
}

function vitalColor(name: string, value: number): string {
  const good = vitalThreshold(name) * 0.5;
  const ok = vitalThreshold(name);
  if (value <= good) return 'bg-green-500';
  if (value <= ok) return 'bg-yellow-500';
  return 'bg-red-500';
}

function MetricCard({ label, value, trend, highlight }: { label: string; value: string; trend?: React.ReactNode; highlight?: 'green' }) {
  return (
    <div className={`bg-[#1e2025] rounded-xl border border-white/10 p-3 sm:p-4 ${
      highlight === 'green' ? 'border-green-500/30 bg-green-500/5' : ''
    }`}>
      <p className={`text-xs mb-1 ${highlight === 'green' ? 'text-green-400' : 'text-gray-500'}`}>{label}</p>
      <p className="text-xl sm:text-2xl font-semibold">{value}</p>
      {trend && <div className="mt-1">{trend}</div>}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-[#1e2025] rounded-xl border border-white/10 p-4 sm:p-6">
      <h2 className="font-medium mb-4">{title}</h2>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Row({ label, value, bar, barColor = 'bg-blue-500' }: { label: string; value: string; bar: number; barColor?: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-gray-300 truncate max-w-[55%]">{label}</span>
      <div className="flex items-center gap-3 flex-shrink-0">
        <div className="w-16 sm:w-24 h-2 bg-white/10 rounded-full overflow-hidden">
          <div className={`h-full ${barColor} rounded-full`} style={{ width: `${bar}%` }} />
        </div>
        <span className="text-gray-400 w-10 sm:w-12 text-right">{value}</span>
      </div>
    </div>
  );
}

function EmptyRow({ mounted }: { mounted: boolean }) {
  return <p className="text-sm text-gray-500 text-center py-8">{mounted ? '暂无数据' : '加载中…'}</p>;
}
