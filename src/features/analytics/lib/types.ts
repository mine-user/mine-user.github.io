export interface PageView {
  id: string;
  path: string;
  referrer: string;
  country?: string;
  browser?: string;
  os?: string;
  device?: 'desktop' | 'mobile' | 'tablet';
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
}

export interface TimeSeriesPoint {
  date: string;
  visitors: number;
  pageViews: number;
}

export interface TopPage {
  path: string;
  pageViews: number;
  visitors: number;
}

export interface TopReferrer {
  referrer: string;
  visitors: number;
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
