"use client";

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { trackPageView, trackEvent, captureError, trackWebVital } from './storage';
import { trackServerEvent, trackServerPageView } from './collector';

/**
 * Analytics tracking hook - automatically tracks page views on route change.
 * Also sets up global error capture and Web Vitals collection.
 *
 * 双写：本机（storage.ts）与服务端（collector.ts）各记一份。
 * 本机那份给当下还没接登录的看板用；服务端那份是跨访客口径的真实数据。
 * 两边失败互不影响，采集永远不能拖累页面。
 */
export function useAnalyticsTracking(): void {
  const pathname = usePathname();

  // Page view tracking
  useEffect(() => {
    if (pathname?.startsWith('/analytics')) return;
    const referrer = document.referrer || 'direct';
    trackPageView(pathname || '/', referrer);
    trackServerPageView(pathname || '/', document.title);
  }, [pathname]);

  // Global error capture (once on mount)
  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      captureError(event.message || 'Unknown error', event.error?.stack);
    };
    const handleRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg = reason instanceof Error ? reason.message : String(reason);
      captureError(`Unhandled rejection: ${msg}`, reason instanceof Error ? reason.stack : undefined);
    };

    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleRejection);

    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  // Web Vitals collection via Performance Observer
  useEffect(() => {
    if (typeof window === 'undefined' || !('PerformanceObserver' in window)) return;

    // LCP - Largest Contentful Paint
    try {
      const lcpObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const lastEntry = entries[entries.length - 1];
        if (lastEntry) trackWebVital('LCP', lastEntry.startTime);
      });
      lcpObserver.observe({ entryTypes: ['largest-contentful-paint'] });
      return () => lcpObserver.disconnect();
    } catch {
      // browser doesn't support LCP
    }
  }, []);

  // CLS - Cumulative Layout Shift
  useEffect(() => {
    if (typeof window === 'undefined' || !('PerformanceObserver' in window)) return;
    try {
      let clsValue = 0;
      const clsObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!(entry as PerformanceEntry & { hadRecentInput?: boolean }).hadRecentInput) {
            clsValue += (entry as PerformanceEntry & { value?: number }).value || 0;
          }
        }
        trackWebVital('CLS', clsValue);
      });
      clsObserver.observe({ entryTypes: ['layout-shift'] });
      return () => clsObserver.disconnect();
    } catch {
      // browser doesn't support CLS
    }
  }, []);

  // FCP - First Contentful Paint
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const paintEntries = performance.getEntriesByName('first-contentful-paint');
      if (paintEntries.length > 0) {
        trackWebVital('FCP', paintEntries[0]!.startTime);
      }
    } catch {
      // ignore
    }
  }, []);

  // TTFB - Time to First Byte
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const navEntries = performance.getEntriesByType('navigation');
      if (navEntries.length > 0) {
        trackWebVital('TTFB', (navEntries[0] as PerformanceNavigationTiming).responseStart);
      }
    } catch {
      // ignore
    }
  }, []);
}

/**
 * Manual event tracking helper
 */
export function useAnalyticsEvent() {
  return (name: string, properties?: Record<string, string | number>) => {
    trackEvent(name, properties);
    trackServerEvent(name);
  };
}
