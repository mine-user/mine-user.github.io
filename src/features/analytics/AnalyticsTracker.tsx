"use client";

import { useAnalyticsTracking } from '@/features/analytics/lib/useAnalytics';

/**
 * Client-side analytics tracker wrapper.
 * Mounted in root layout to enable automatic page view tracking site-wide.
 */
export function AnalyticsTracker() {
  useAnalyticsTracking();
  return null;
}
