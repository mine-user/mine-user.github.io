export interface PageView {
  id: string;
  path: string;
  referrer: string;
  country?: string;
  region?: string;
  city?: string;
  browser?: string;
  os?: string;
  device?: 'desktop' | 'mobile' | 'tablet';
  screen?: string;
  language?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  timestamp: number;
  duration: number;
}

export interface AnalyticsData {
  pageViews: PageView[];
  events: AnalyticsEvent[];
}

export interface AnalyticsEvent {
  id: string;
  name: string;
  path: string;
  properties?: Record<string, string | number>;
  timestamp: number;
}

export interface MetricSummary {
  visitors: number;
  visits: number;
  pageViews: number;
  bounceRate: number;
  avgDuration: number;
  currentVisitors: number;
}

export interface TimeSeriesPoint {
  date: string;
  visitors: number;
  pageViews: number;
}

export interface RealtimePoint {
  minute: string;
  visitors: number;
  pageViews: number;
}

export interface TopPage {
  path: string;
  pageViews: number;
  visitors: number;
  avgDuration: number;
}

export interface TopReferrer {
  referrer: string;
  visitors: number;
  pageViews: number;
}

export interface TopCountry {
  country: string;
  visitors: number;
}

export interface DeviceBreakdown {
  type: 'desktop' | 'mobile' | 'tablet';
  count: number;
}

export interface BrowserBreakdown {
  browser: string;
  count: number;
}

export interface OsBreakdown {
  os: string;
  count: number;
}

export interface ScreenBreakdown {
  resolution: string;
  count: number;
}

export interface LanguageBreakdown {
  language: string;
  count: number;
}

export interface UtmSourceBreakdown {
  source: string;
  visitors: number;
  pageViews: number;
}

export interface UtmMediumBreakdown {
  medium: string;
  visitors: number;
}

export interface UtmCampaignBreakdown {
  campaign: string;
  visitors: number;
}

export interface SessionRecord {
  id: string;
  path: string;
  referrer: string;
  browser: string;
  os: string;
  device: string;
  startTime: number;
  endTime: number;
  pageCount: number;
}

export interface EventSummary {
  name: string;
  count: number;
}

export interface WeekdayHeatmap {
  day: number; // 0=Sun ... 6=Sat
  hour: number; // 0-23
  count: number;
}
