"use client";

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { trackPageView, trackEvent } from './storage';

/**
 * Analytics tracking hook - automatically tracks page views on route change.
 * Place this in the root layout to enable site-wide tracking.
 */
export function useAnalyticsTracking(): void {
  const pathname = usePathname();
  
  useEffect(() => {
    // Skip dashboard page itself to avoid inflating stats
    if (pathname?.startsWith('/analytics')) return;
    
    const referrer = document.referrer || 'direct';
    trackPageView(pathname || '/', referrer);
  }, [pathname]);
}

/**
 * Manual event tracking helper
 */
export function useAnalyticsEvent() {
  return (name: string, properties?: Record<string, string | number>) => {
    trackEvent(name, properties);
  };
}
