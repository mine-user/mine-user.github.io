export { default as Dashboard } from './Dashboard';
export { AnalyticsTracker } from './AnalyticsTracker';
export { useAnalyticsTracking, useAnalyticsEvent } from './lib/useAnalytics';
export {
  trackPageView,
  trackEvent,
  getData,
  getMetricSummary,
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
  getCurrentVisitors,
  clearData,
} from './lib/storage';
export * from './lib/types';
