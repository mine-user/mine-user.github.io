import type { AnalyticsData, PageView, AnalyticsEvent, MetricSummary, TimeSeriesPoint, TopPage, TopReferrer, TopCountry, DeviceBreakdown, BrowserBreakdown } from './types';

const STORAGE_KEY = 'mine_analytics_data';
const MAX_ENTRIES = 5000;

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function safeLoad(): AnalyticsData {
  if (typeof window === 'undefined') return { pageViews: [], events: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { pageViews: [], events: [] };
    return JSON.parse(raw) as AnalyticsData;
  } catch {
    return { pageViews: [], events: [] };
  }
}

function safeSave(data: AnalyticsData): void {
  if (typeof window === 'undefined') return;
  try {
    if (data.pageViews.length > MAX_ENTRIES) {
      data.pageViews = data.pageViews.slice(-MAX_ENTRIES);
    }
    if (data.events.length > MAX_ENTRIES) {
      data.events = data.events.slice(-MAX_ENTRIES);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // storage full or unavailable - silently drop
  }
}

export function trackPageView(path: string, referrer: string): void {
  const data = safeLoad();
  const now = Date.now();
  const sessionId = getSessionId();
  
  const pageView: PageView = {
    id: generateId(),
    path,
    referrer: referrer || 'direct',
    device: getDeviceType(),
    browser: getBrowserName(),
    timestamp: now,
    duration: 0,
  };
  
  data.pageViews.push(pageView);
  safeSave(data);
  
  // Update duration of previous page view in same session
  updateLastPageDuration(now);
}

function updateLastPageDuration(now: number): void {
  const data = safeLoad();
  if (data.pageViews.length < 2) return;
  
  const last = data.pageViews[data.pageViews.length - 2];
  if (last.duration === 0) {
    last.duration = Math.min(now - last.timestamp, 3600000);
  }
  safeSave(data);
}

export function trackEvent(name: string, properties?: Record<string, string | number>): void {
  const data = safeLoad();
  const event: AnalyticsEvent = {
    id: generateId(),
    name,
    path: typeof window !== 'undefined' ? window.location.pathname : '/',
    properties,
    timestamp: Date.now(),
  };
  data.events.push(event);
  safeSave(data);
}

function getSessionId(): string {
  if (typeof window === 'undefined') return '';
  let sid = sessionStorage.getItem('analytics_sid');
  if (!sid) {
    sid = generateId();
    sessionStorage.setItem('analytics_sid', sid);
  }
  return sid;
}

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
  if (ua.includes('Chrome')) return 'Chrome';
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Safari')) return 'Safari';
  if (ua.includes('Opera')) return 'Opera';
  return 'Other';
}

// --- Query functions for dashboard ---

export function getData(): AnalyticsData {
  return safeLoad();
}

export function getMetricSummary(days: number = 30): MetricSummary {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  
  const uniqueVisitors = new Set(views.map((v) => `${v.path}-${v.referrer}-${new Date(v.timestamp).toDateString()}`)).size;
  const visits = new Set(views.map((v) => new Date(v.timestamp).toDateString())).size;
  const totalPageViews = views.length;
  
  const avgDuration = views.length > 0
    ? views.reduce((sum, v) => sum + v.duration, 0) / views.length
    : 0;
  
  // Bounce rate: single-page sessions / total sessions (approximate by unique day-path combos)
  const pathByDay = new Map<string, Set<string>>();
  views.forEach((v) => {
    const day = new Date(v.timestamp).toDateString();
    if (!pathByDay.has(day)) pathByDay.set(day, new Set());
    pathByDay.get(day)!.add(v.path);
  });
  const singlePageSessions = Array.from(pathByDay.values()).filter((paths) => paths.size === 1).length;
  const bounceRate = pathByDay.size > 0 ? (singlePageSessions / pathByDay.size) * 100 : 0;
  
  return {
    visitors: uniqueVisitors,
    visits: Math.max(visits, 1),
    pageViews: totalPageViews,
    bounceRate: Math.round(bounceRate * 10) / 10,
    avgDuration: Math.round(avgDuration / 1000),
  };
}

export function getTimeSeries(days: number = 30): TimeSeriesPoint[] {
  const data = safeLoad();
  const result: TimeSeriesPoint[] = [];
  
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const dateStr = date.toISOString().split('T')[0];
    const dayStart = new Date(dateStr).getTime();
    const dayEnd = dayStart + 24 * 60 * 60 * 1000;
    
    const dayViews = data.pageViews.filter(
      (v) => v.timestamp >= dayStart && v.timestamp < dayEnd
    );
    
    const uniqueVisitors = new Set(dayViews.map((v) => `${v.referrer}-${v.path}`)).size;
    
    result.push({
      date: dateStr,
      visitors: uniqueVisitors,
      pageViews: dayViews.length,
    });
  }
  
  return result;
}

export function getTopPages(days: number = 30, limit: number = 10): TopPage[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  
  const pageMap = new Map<string, { pageViews: number; visitors: Set<string> }>();
  
  views.forEach((v) => {
    if (!pageMap.has(v.path)) {
      pageMap.set(v.path, { pageViews: 0, visitors: new Set() });
    }
    const entry = pageMap.get(v.path)!;
    entry.pageViews++;
    entry.visitors.add(v.referrer);
  });
  
  return Array.from(pageMap.entries())
    .map(([path, stats]) => ({
      path,
      pageViews: stats.pageViews,
      visitors: stats.visitors.size,
    }))
    .sort((a, b) => b.pageViews - a.pageViews)
    .slice(0, limit);
}

export function getTopReferrers(days: number = 30, limit: number = 10): TopReferrer[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  
  const refMap = new Map<string, number>();
  views.forEach((v) => {
    const ref = v.referrer || 'direct';
    refMap.set(ref, (refMap.get(ref) || 0) + 1);
  });
  
  return Array.from(refMap.entries())
    .map(([referrer, count]) => ({ referrer, visitors: count }))
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, limit);
}

export function getDeviceBreakdown(days: number = 30): DeviceBreakdown[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  
  const counts: Record<string, number> = { desktop: 0, mobile: 0, tablet: 0 };
  views.forEach((v) => {
    counts[v.device || 'desktop']++;
  });
  
  return (Object.entries(counts) as [DeviceBreakdown['type'], number][]).map(([type, count]) => ({
    type,
    count,
  }));
}

export function getBrowserBreakdown(days: number = 30, limit: number = 5): BrowserBreakdown[] {
  const data = safeLoad();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const views = data.pageViews.filter((v) => v.timestamp >= cutoff);
  
  const counts = new Map<string, number>();
  views.forEach((v) => {
    const b = v.browser || 'Other';
    counts.set(b, (counts.get(b) || 0) + 1);
  });
  
  return Array.from(counts.entries())
    .map(([browser, count]) => ({ browser, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function clearData(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
}
