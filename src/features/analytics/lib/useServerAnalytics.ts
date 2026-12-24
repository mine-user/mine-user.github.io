'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { SITE_ANALYTICS_SERVER_ENABLED } from '@/config/site/analytics';
import {
  fetchActive,
  fetchGoals,
  fetchMetrics,
  fetchPageviews,
  fetchRanked,
  fetchRetention,
  fetchShares,
  fetchSummary,
  type AnalyticsPoint,
  type AnalyticsRange,
  type AnalyticsSummary,
  type GoalRow,
  type RetentionReport,
  type ShareLink,
} from './analyticsApi';
import { getAuthSessionSnapshot, subscribeAuth } from './auth';

const DAY_MS = 24 * 60 * 60 * 1000;
/** 实时在线：20 秒一次，比服务端 5 分钟窗口小得多，够看出「有人在看」 */
const ACTIVE_POLL_MS = 20_000;

export interface ServerAnalyticsData {
  range: AnalyticsRange;
  summary: AnalyticsSummary;
  pageviews: AnalyticsPoint[];
  pages: AnalyticsPoint[];
  referrers: AnalyticsPoint[];
  channels: AnalyticsPoint[];
  entry: AnalyticsPoint[];
  exit: AnalyticsPoint[];
  events: AnalyticsPoint[];
  browsers: AnalyticsPoint[];
  oses: AnalyticsPoint[];
  devices: AnalyticsPoint[];
  screens: AnalyticsPoint[];
  languages: AnalyticsPoint[];
  countries: AnalyticsPoint[];
  goals: GoalRow[];
  retention: RetentionReport;
  shares: ShareLink[];
  /** 服务端返回这批次数据的时间（毫秒），用来显示「刚刚更新」 */
  fetchedAt: number;
}

export type ServerStatus = 'disabled' | 'signed-out' | 'loading' | 'ready' | 'error';

export interface ServerAnalytics {
  status: ServerStatus;
  data: ServerAnalyticsData | null;
  error: string | null;
  /** 最近 5 分钟在线人数 */
  active: number;
  /** 重新拉一遍（改时间范围、新建目标、删分享链接之后都要它） */
  reload: () => void;
}

function describeError(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : String(cause);
  if (message === 'unauthorized') return '当前账号没有查询权限：token 过期，或该账号不在 analytics_admin 名单里。';
  if (message === 'not-signed-in') return '登录状态已失效，请重新登录。';
  return `读取服务端数据失败：${message}`;
}

/**
 * 一次把首屏要用的报表全部拉回来。
 *
 * 为什么不做成「切 tab 再拉」：这个看板是自用管理页，17 个 RPC 在服务端是并行的，
 * 一次拉完换来的是切 tab 零等待；拆成懒加载反而要维护一堆 loading 分支。
 */
async function loadAll(range: AnalyticsRange): Promise<Omit<ServerAnalyticsData, 'fetchedAt'>> {
  const unit = range.to - range.from <= 2 * DAY_MS ? 'hour' : 'day';

  const [
    summary,
    pageviews,
    pages,
    referrers,
    channels,
    entry,
    exit,
    events,
    browsers,
    oses,
    devices,
    screens,
    languages,
    countries,
    goalReport,
    retention,
    shares,
  ] = await Promise.all([
    fetchSummary(range),
    fetchPageviews(range, unit),
    fetchMetrics('path', range),
    fetchMetrics('referrer', range),
    fetchRanked('channels', range),
    fetchRanked('entry', range),
    fetchRanked('exit', range),
    fetchMetrics('event', range),
    fetchMetrics('browser', range),
    fetchMetrics('os', range),
    fetchMetrics('device', range),
    fetchMetrics('screen', range),
    fetchMetrics('language', range),
    fetchMetrics('country', range),
    fetchGoals(range),
    fetchRetention(range),
    fetchShares(),
  ]);

  return {
    range,
    summary,
    pageviews,
    pages,
    referrers,
    channels,
    entry,
    exit,
    events,
    browsers,
    oses,
    devices,
    screens,
    languages,
    countries,
    goals: goalReport.goals,
    retention,
    shares,
  };
}

export function useServerAnalytics(days: number): ServerAnalytics {
  // 登录态是外部 store：登录/退出登录后，依赖它的报表会自动重拉
  const session = useSyncExternalStore(subscribeAuth, getAuthSessionSnapshot, () => null);
  const token = session?.accessToken ?? null;

  const [data, setData] = useState<ServerAnalyticsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!SITE_ANALYTICS_SERVER_ENABLED || !token) return;

    // 用 alive 标记代替 AbortController：这些请求都很短，收益不值得到处透传 signal
    let alive = true;
    const to = Date.now();
    const range = { from: to - days * DAY_MS, to };

    void (async () => {
      try {
        const next = await loadAll(range);
        if (!alive) return;
        setData({ ...next, fetchedAt: Date.now() });
        setError(null);
      } catch (cause) {
        // 失败时保留上一批数据：看板突然全空比显示旧数更让人误解
        if (alive) setError(describeError(cause));
      }
    })();

    return () => {
      alive = false;
    };
  }, [days, token, nonce]);

  useEffect(() => {
    if (!SITE_ANALYTICS_SERVER_ENABLED || !token) return;

    let alive = true;
    const read = async () => {
      try {
        const value = await fetchActive(5);
        if (alive) setActive(value);
      } catch {
        // 实时数字失败不影响整体：下次轮询自己会好
      }
    };

    void read();
    const timer = setInterval(() => {
      void read();
    }, ACTIVE_POLL_MS);

    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [token]);

  const reload = useCallback(() => {
    setNonce((value) => value + 1);
  }, []);

  // 状态是推导出来的，不在 effect 里同步 set：否则会撞上 react-hooks/set-state-in-effect
  const status: ServerStatus = !SITE_ANALYTICS_SERVER_ENABLED
    ? 'disabled'
    : !token
      ? 'signed-out'
      : error
        ? 'error'
        : data
          ? 'ready'
          : 'loading';

  return { status, data, error, active, reload };
}
