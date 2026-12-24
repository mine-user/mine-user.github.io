import type {
  AnalyticsData,
  PageView,
  AnalyticsEvent,
  ScriptError,
  WebVital,
  Annotation,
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
  SessionRecord,
  EventSummary,
  WeekdayHeatmap,
  VitalSummary,
  ErrorSummary,
} from './types';

const STORAGE_KEY = 'mine_analytics_data';
const MAX_ENTRIES = 10000;

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function safeLoad(): AnalyticsData {
  if (typeof window === 'undefined') return { pageViews: [], events: [], errors: [], vitals: [], annotations: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { pageViews: [], events: [], errors: [], vitals: [], annotations: [] };
    const data = JSON.parse(raw) as AnalyticsData;
    return {
      pageViews: data.pageViews || [],
      events: data.events || [],
      errors: data.errors || [],
      vitals: data.vitals || [],
      annotations: data.annotations || [],
    };
  } catch {
    return { pageViews: [], events: [], errors: [], vitals: [], annotations: [] };
  }
}

function safeSave(data: AnalyticsData): void {
  if (typeof window === 'undefined') return;
  try {
    if (data.pageViews.length > MAX_ENTRIES) data.pageViews = data.pageViews.slice(-MAX_ENTRIES);
    if (data.events.length > MAX_ENTRIES) data.events = data.events.slice(-MAX_ENTRIES);
    if (data.errors.length > MAX_ENTRIES) data.errors = data.errors.slice(-MAX_ENTRIES);
    if (data.vitals.length > MAX_ENTRIES) data.vitals = data.vitals.slice(-MAX_ENTRIES);
    if (data.annotations.length > 500) data.annotations = data.annotations.slice(-500);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // storage full
  }
}

// --- Detection helpers ---

function getDeviceType(): 'desktop' | 'mobile' | 'tablet' {
  if (typeof window === 'undefined') return 'desktop';
  const ua = navigator.userAgent;
  if (/tablet|ipad|playbook|silk/i.test(ua)) return 'tablet';
  if (/mobile|iphone|ipod|android|blackberry|opera|mini|windows\sce|palm|smartphone|iemobile/i.test(ua)) return 'mobile';
  return 'desktop';
}

function getBrowserName(): string {
  if (typeof window === 'undefined') return 'unknown';
  const ua = navigator.userAgent;
  if (ua.includes('Edg')) return 'Edge';
  if (ua.includes('OPR')) return 'Opera';
  if (ua.includes('Chrome')) return 'Chrome';
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Safari')) return 'Safari';
  if (ua.includes('MSIE') || ua.includes('Trident')) return 'IE';
  return 'Other';
}

function getOsName(): string {
  if (typeof window === 'undefined') return 'unknown';
  const ua = navigator.userAgent;
  if (/Windows NT 10/.test(ua)) return 'Windows 10/11';
  if (/Windows NT 6/.test(ua)) return 'Windows 7/8';
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/Android/.test(ua)) return 'Android';
  if (/iPhone|iPad/.test(ua)) return 'iOS';
  if (/Linux/.test(ua)) return 'Linux';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  return 'Other';
}

function getScreenSize(): string {
  if (typeof window === 'undefined') return '';
  return `${window.screen.width}x${window.screen.height}`;
}

function getLanguage(): string {
  if (typeof navigator === 'undefined') return '';
  return navigator.language || '';
}

function getUTMParams(): { source?: string; medium?: string; campaign?: string } {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.search);
  return {
    source: params.get('utm_source') || undefined,
    medium: params.get('utm_medium') || undefined,
    campaign: params.get('utm_campaign') || undefined,
  };
}

// --- Tracking API ---

export function trackPageView(path: string, referrer: string): void {
  if (typeof window === 'undefined') return;
  const data = safeLoad();
  const now = Date.now();
  const utm = getUTMParams();

  const pageView: PageView = {
    id: generateId(),
    path,
    referrer: referrer || 'direct',
    browser: getBrowserName(),
    os: getOsName(),
    device: getDeviceType(),
    screen: getScreenSize(),
    language: getLanguage(),
    utmSource: utm.source,
    utmMedium: utm.medium,
    utmCampaign: utm.campaign,
    timestamp: now,
    duration: 0,
  };

  data.pageViews.push(pageView);
  safeSave(data);

  if (data.pageViews.length >= 2) {
    const prev = data.pageViews[data.pageViews.length - 2]!;
    if (prev.duration === 0) {
      prev.duration = Math.min(now - prev.timestamp, 3600000);
    }
  }
}

export function trackEvent(name: string, properties?: Record<string, string | number>): void {
  if (typeof window === 'undefined') return;
  const data = safeLoad();
  const event: AnalyticsEvent = {
    id: generateId(),
    name,
    path: window.location.pathname,
    properties,
    timestamp: Date.now(),
  };
  data.events.push(event);
  safeSave(data);
}

export function captureError(message: string, stack?: string): void {
  if (typeof window === 'undefined') return;
  const data = safeLoad();
  const error: ScriptError = {
    id: generateId(),
    message,
    stack: stack?.slice(0, 500),
    path: window.location.pathname,
    timestamp: Date.now(),
  };
  data.errors.push(error);
  safeSave(data);
}

export function trackWebVital(name: WebVital['name'], value: number): void {
  if (typeof window === 'undefined') return;
  const data = safeLoad();
  const vital: WebVital = {
    id: generateId(),
    name,
    value: Math.round(value * 100) / 100,
    path: window.location.pathname,
    timestamp: Date.now(),
  };
  data.vitals.push(vital);
  safeSave(data);
}

export function addAnnotation(note: string): void {
  if (typeof window === 'undefined') return;
  const data = safeLoad();
  const now = Date.now();
  const annotation: Annotation = {
    id: generateId(),
    date: new Date().toISOString().split('T')[0]!,
    note,
    timestamp: now,
  };
  data.annotations.push(annotation);
  safeSave(data);
}

export function removeAnnotation(id: string): void {
  if (typeof window === 'undefined') return;
  const data = safeLoad();
  data.annotations = data.annotations.filter((a) => a.id !== id);
  safeSave(data);
}

// --- Query API ---

export function getData(): AnalyticsData {
  return safeLoad();
}

export function getCurrentVisitors(): number {
  const data = safeLoad();
  const fiveMinAgo = Date.now() - 5 * 60 * 1000;
  const recent = data.pageViews.filter((v) => v.timestamp >= fiveMinAgo);
  return new Set(recent.map((v) => `${v.referrer}-${v.path}-${new Date(v.timestamp).toDateString()}`)).size;
}

function computeMetrics(cutoff: number): Omit<MetricSummary, 'currentVisitors'> {
  const data = safeLoad();
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);

  const uniqueVisitors = new Set(
    views.map((v) => `${v.path}-${v.referrer}-${new Date(v.timestamp).toDateString()}`)
  ).size;
  const visits = new Set(views.map((v) => new Date(v.timestamp).toDateString())).size;
  const totalPageViews = views.length;

  const avgDuration = views.length > 0 ? views.reduce((sum, v) => sum + v.duration, 0) / views.length : 0;

  const pathByDay = new Map<string, Set<string>>();
  views.forEach((v) => {
    const day = new Date(v.timestamp).toDateString();
    if (!pathByDay.has(day)) pathByDay.set(day, new Set());
    pathByDay.get(day)!.add(v.path);
  });
  const singlePageSessions = Array.from(pathByDay.values()).filter((p) => p.size === 1).length;
  const bounceRate = pathByDay.size > 0 ? (singlePageSessions / pathByDay.size) * 100 : 0;

  return {
    visitors: uniqueVisitors,
    visits: Math.max(visits, 1),
    pageViews: totalPageViews,
    bounceRate: Math.round(bounceRate * 10) / 10,
    avgDuration: Math.round(avgDuration / 1000),
  };
}

export function getMetricSummary(days: number = 30): MetricSummary {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return { ...computeMetrics(cutoff), currentVisitors: getCurrentVisitors() };
}

export function getComparison(days: number = 30): MetricComparison {
  const now = Date.now();
  const currentCutoff = now - days * 24 * 60 * 60 * 1000;
  const prevCutoff = now - days * 2 * 24 * 60 * 60 * 1000;

  const current = computeMetrics(currentCutoff);
  const prev = computeMetrics(prevCutoff);

  const pct = (curr: number, prevVal: number) => {
    if (prevVal === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prevVal) / prevVal) * 1000) / 10;
  };

  return {
    visitors: pct(current.visitors, prev.visitors),
    pageViews: pct(current.pageViews, prev.pageViews),
    visits: pct(current.visits, prev.visits),
    bounceRate: pct(current.bounceRate, prev.bounceRate),
    avgDuration: pct(current.avgDuration, prev.avgDuration),
  };
}

export function getTimeSeries(days: number = 30): TimeSeriesPoint[] {
  const data = safeLoad();
  const result: TimeSeriesPoint[] = [];

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const dateStr = date.toISOString().split('T')[0]!;
    const dayStart = new Date(dateStr).getTime();
    const dayEnd = dayStart + 24 * 60 * 60 * 1000;

    const dayViews = data.pageViews.filter((v) => v.timestamp >= dayStart && v.timestamp < dayEnd);
    const uniqueVisitors = new Set(dayViews.map((v) => `${v.referrer}-${v.path}`)).size;

    result.push({ date: dateStr, visitors: uniqueVisitors, pageViews: dayViews.length });
  }
  return result;
}

export function getRealtimeSeries(minutes: number = 30): RealtimePoint[] {
  const data = safeLoad();
  const now = Date.now();
  const result: RealtimePoint[] = [];

  for (let i = minutes - 1; i >= 0; i--) {
    const minuteStart = now - i * 60 * 1000;
    const minuteEnd = minuteStart + 60 * 1000;
    const label = new Date(minuteStart).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });

    const bucket = data.pageViews.filter((v) => v.timestamp >= minuteStart && v.timestamp < minuteEnd);
    result.push({
      minute: label,
      visitors: new Set(bucket.map((v) => `${v.referrer}-${v.path}`)).size,
      pageViews: bucket.length,
    });
  }
  return result;
}

export function getTopPages(days: number = 30, limit: number = 10): TopPage[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);

  const pageMap = new Map<string, { pageViews: number; visitors: Set<string>; totalDuration: number }>();
  views.forEach((v) => {
    if (!pageMap.has(v.path)) pageMap.set(v.path, { pageViews: 0, visitors: new Set(), totalDuration: 0 });
    const entry = pageMap.get(v.path)!;
    entry.pageViews++;
    entry.visitors.add(v.referrer);
    entry.totalDuration += v.duration;
  });

  return Array.from(pageMap.entries())
    .map(([path, stats]) => ({
      path,
      pageViews: stats.pageViews,
      visitors: stats.visitors.size,
      avgDuration: Math.round(stats.totalDuration / (stats.pageViews || 1) / 1000),
    }))
    .sort((a, b) => b.pageViews - a.pageViews)
    .slice(0, limit);
}

export function getTopReferrers(days: number = 30, limit: number = 10): TopReferrer[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);

  const refMap = new Map<string, { visitors: Set<string>; pageViews: number }>();
  views.forEach((v) => {
    const ref = v.referrer || 'direct';
    if (!refMap.has(ref)) refMap.set(ref, { visitors: new Set(), pageViews: 0 });
    const entry = refMap.get(ref)!;
    entry.pageViews++;
    entry.visitors.add(v.path);
  });

  return Array.from(refMap.entries())
    .map(([referrer, stats]) => ({ referrer, visitors: stats.visitors.size, pageViews: stats.pageViews }))
    .sort((a, b) => b.pageViews - a.pageViews)
    .slice(0, limit);
}

export function getDeviceBreakdown(days: number = 30): DeviceBreakdown[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  const counts: Record<string, number> = { desktop: 0, mobile: 0, tablet: 0 };
  views.forEach((v) => { counts[v.device || 'desktop']++; });
  return (Object.entries(counts) as [DeviceBreakdown['type'], number][]).map(([type, count]) => ({ type, count }));
}

export function getBrowserBreakdown(days: number = 30, limit: number = 5): BrowserBreakdown[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  const counts = new Map<string, number>();
  views.forEach((v) => { const b = v.browser || 'Other'; counts.set(b, (counts.get(b) || 0) + 1); });
  return Array.from(counts.entries())
    .map(([browser, count]) => ({ browser, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function getOsBreakdown(days: number = 30, limit: number = 5): OsBreakdown[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  const counts = new Map<string, number>();
  views.forEach((v) => { const os = v.os || 'Other'; counts.set(os, (counts.get(os) || 0) + 1); });
  return Array.from(counts.entries())
    .map(([os, count]) => ({ os, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function getScreenBreakdown(days: number = 30, limit: number = 8): ScreenBreakdown[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  const counts = new Map<string, number>();
  views.forEach((v) => { const s = v.screen || 'unknown'; counts.set(s, (counts.get(s) || 0) + 1); });
  return Array.from(counts.entries())
    .map(([resolution, count]) => ({ resolution, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function getLanguageBreakdown(days: number = 30, limit: number = 5): LanguageBreakdown[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  const counts = new Map<string, number>();
  views.forEach((v) => { const lang = v.language ? v.language.split('-')[0] : 'unknown'; counts.set(lang, (counts.get(lang) || 0) + 1); });
  return Array.from(counts.entries())
    .map(([language, count]) => ({ language, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function getUtmSources(days: number = 30, limit: number = 10): UtmSourceBreakdown[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff && v.utmSource);
  const map = new Map<string, { visitors: Set<string>; pageViews: number }>();
  views.forEach((v) => {
    const s = v.utmSource!;
    if (!map.has(s)) map.set(s, { visitors: new Set(), pageViews: 0 });
    const entry = map.get(s)!;
    entry.pageViews++;
    entry.visitors.add(v.path);
  });
  return Array.from(map.entries())
    .map(([source, stats]) => ({ source, visitors: stats.visitors.size, pageViews: stats.pageViews }))
    .sort((a, b) => b.pageViews - a.pageViews)
    .slice(0, limit);
}

export function getUtmMediums(days: number = 30, limit: number = 10): UtmMediumBreakdown[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff && v.utmMedium);
  const map = new Map<string, Set<string>>();
  views.forEach((v) => { const m = v.utmMedium!; if (!map.has(m)) map.set(m, new Set()); map.get(m)!.add(v.path); });
  return Array.from(map.entries())
    .map(([medium, visitors]) => ({ medium, visitors: visitors.size }))
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, limit);
}

export function getUtmCampaigns(days: number = 30, limit: number = 10): UtmCampaignBreakdown[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff && v.utmCampaign);
  const map = new Map<string, Set<string>>();
  views.forEach((v) => { const c = v.utmCampaign!; if (!map.has(c)) map.set(c, new Set()); map.get(c)!.add(v.path); });
  return Array.from(map.entries())
    .map(([campaign, visitors]) => ({ campaign, visitors: visitors.size }))
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, limit);
}

export function getEvents(days: number = 30, limit: number = 10): EventSummary[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const events = data.events.filter((e) => e.timestamp >= cutoff);
  const counts = new Map<string, number>();
  events.forEach((e) => { counts.set(e.name, (counts.get(e.name) || 0) + 1); });
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function getSessions(days: number = 30, limit: number = 10): SessionRecord[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  const sessions = new Map<string, PageView[]>();
  views.forEach((v) => {
    const day = new Date(v.timestamp).toDateString();
    const key = `${day}-${v.referrer}`;
    if (!sessions.has(key)) sessions.set(key, []);
    sessions.get(key)!.push(v);
  });
  return Array.from(sessions.entries())
    .map(([key, pages]) => {
      const sorted = pages.sort((a, b) => a.timestamp - b.timestamp);
      const first = sorted[0]!;
      const last = sorted[sorted.length - 1]!;
      return {
        id: key,
        path: first.path,
        referrer: first.referrer,
        browser: first.browser || '',
        os: first.os || '',
        device: first.device || '',
        startTime: first.timestamp,
        endTime: last.timestamp,
        pageCount: sorted.length,
      };
    })
    .sort((a, b) => b.startTime - a.startTime)
    .slice(0, limit);
}

export function getWeekdayHeatmap(days: number = 90): WeekdayHeatmap[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  const grid: WeekdayHeatmap[] = [];
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) grid.push({ day: d, hour: h, count: 0 });
  }
  views.forEach((v) => {
    const date = new Date(v.timestamp);
    const entry = grid[date.getDay() * 24 + date.getHours()];
    if (entry) entry.count++;
  });
  return grid;
}

export function getVitalsSummary(days: number = 30): VitalSummary[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const vitals = data.vitals.filter((v) => v.timestamp >= cutoff);
  const names: WebVital['name'][] = ['LCP', 'CLS', 'INP', 'FCP', 'TTFB'];

  return names.map((name) => {
    const values = vitals.filter((v) => v.name === name).map((v) => v.value).sort((a, b) => a - b);
    if (values.length === 0) return { name, avg: 0, p75: 0 };
    const avg = values.reduce((s, v) => s + v, 0) / values.length;
    const p75 = values[Math.floor(values.length * 0.75)]!;
    return { name, avg: Math.round(avg * 100) / 100, p75: Math.round(p75 * 100) / 100 };
  });
}

export function getErrorSummary(days: number = 30, limit: number = 10): ErrorSummary[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const errors = data.errors.filter((e) => e.timestamp >= cutoff);
  const map = new Map<string, { count: number; lastSeen: number }>();
  errors.forEach((e) => {
    if (!map.has(e.message)) map.set(e.message, { count: 0, lastSeen: 0 });
    const entry = map.get(e.message)!;
    entry.count++;
    if (e.timestamp > entry.lastSeen) entry.lastSeen = e.timestamp;
  });
  return Array.from(map.entries())
    .map(([message, stats]) => ({ message, count: stats.count, lastSeen: stats.lastSeen }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function getAnnotations(): Annotation[] {
  return safeLoad().annotations.sort((a, b) => b.timestamp - a.timestamp);
}

/** 导出所有数据为 JSON，用于备份或迁移 */
export function exportData(): string {
  return JSON.stringify(safeLoad(), null, 2);
}

/** 从 JSON 导入数据 */
export function importData(json: string): boolean {
  try {
    const data = JSON.parse(json) as AnalyticsData;
    if (!data.pageViews || !Array.isArray(data.pageViews)) return false;
    safeSave({
      pageViews: data.pageViews,
      events: data.events || [],
      errors: data.errors || [],
      vitals: data.vitals || [],
      annotations: data.annotations || [],
    });
    return true;
  } catch {
    return false;
  }
}

export function clearData(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
}
