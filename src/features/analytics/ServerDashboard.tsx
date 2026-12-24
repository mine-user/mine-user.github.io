'use client';

import { useState } from 'react';
import { AuthBar } from './AuthBar';
import { GoalPanel } from './GoalPanel';
import { SharePanel } from './SharePanel';
import { ExportPanel, FunnelPanel, RetentionPanel } from './InsightPanels';
import { useServerAnalytics } from './lib/useServerAnalytics';
import {
  Bars,
  MetricCard,
  Notice,
  Panel,
  TrendChart,
  formatDuration,
  formatNumber,
  formatPercent,
} from './ui';

const RANGES = [
  { label: '24 小时', days: 1 },
  { label: '7 天', days: 7 },
  { label: '30 天', days: 30 },
  { label: '90 天', days: 90 },
] as const;

const CHIP = 'rounded-md px-2 py-1 text-xs transition-colors';
const CHIP_ON = `${CHIP} bg-blue-500/15 text-blue-300`;
const CHIP_OFF = `${CHIP} text-gray-400 hover:bg-white/5 hover:text-gray-200`;

/**
 * 服务端看板：与 Dashboard（本机 localStorage 版）同一个入口，数据换成正经聚合的服务端报表。
 *
 * 为什么不直接在 Dashboard 上改：那个组件的数据源是「本机收集的原始事件」，
 * 而服务端给的是聚合结果（summary / 时间序列 / 维度榜），两套形状对不上。
 * 硬接只会让 34KB 的组件里到处出现「有服务端就没有明细」的分支。
 */
export function ServerDashboard() {
  const [days, setDays] = useState(7);
  const { status, data: fetched, error, active, reload } = useServerAnalytics(days);

  /**
   * 退出登录后必须把已经拉到的数据一起藏起来。
   *
   * 只看 `data` 是不够的：token 被 signOut 清掉之后 hook 里那批数据还在内存里，
   * 面板会继续渲染，「退出登录」就变成了只换个按钮文字。
   * 这里按登录态把它挡在渲染之外，等于同步撤掉屏幕上的数据。
   */
  const data = status === 'signed-out' || status === 'disabled' ? null : fetched;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 text-gray-200">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-gray-100">网站统计</h1>
          <p className="mt-1 max-w-lg text-xs leading-relaxed text-gray-500">
            数据来自自建统计服务（Supabase Edge Function），是跨访客口径；Vercel 与 GitHub
            Pages 读同一份，静态导出的站点也能看到服务端聚合结果。
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <AuthBar />
          <div className="flex items-center gap-1">
            {RANGES.map((range) => (
              <button
                key={range.days}
                type="button"
                onClick={() => setDays(range.days)}
                className={range.days === days ? CHIP_ON : CHIP_OFF}
              >
                {range.label}
              </button>
            ))}
            <button
              type="button"
              onClick={reload}
              className={`${CHIP} ml-1 border border-white/10 text-gray-300 hover:bg-white/5`}
            >
              刷新
            </button>
          </div>
        </div>
      </header>

      <div className="space-y-4">
        {status === 'disabled' ? (
          <Notice tone="info">
            当前构建未配置统计服务地址（<code>SITE_ANALYTICS_SERVER</code> 为空），看板回退到本机数据。
          </Notice>
        ) : null}

        {status === 'signed-out' ? (
          <Panel title="需要登录">
            <p className="text-xs leading-relaxed text-gray-400">
              查询接口读的是服务端数据库（service_role），所以要求管理员身份。请用右上角的邮箱密码登录；账号必须在{' '}
              <code className="text-gray-300">analytics_admin</code>{' '}
              名单里，否则登录成功也读不到数据。
            </p>
          </Panel>
        ) : null}

        {error ? (
          <Notice tone="error">
            {error}
            {data ? '（下面显示的是上一次成功获取的数据）' : null}
          </Notice>
        ) : null}

        {!data && !error && status === 'loading' ? (
          <p className="text-xs text-gray-500">正在读取服务端数据…</p>
        ) : null}

        {data ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <MetricCard label="访客" value={formatNumber(data.summary.visitors)} />
              <MetricCard label="浏览量" value={formatNumber(data.summary.pageviews)} />
              <MetricCard label="访问次数" value={formatNumber(data.summary.visits)} />
              <MetricCard label="跳出率" value={formatPercent(data.summary.bouncerate)} />
              <MetricCard
                label="平均停留"
                value={formatDuration(
                  data.summary.visits > 0 ? data.summary.totaltime / data.summary.visits : 0,
                )}
              />
              <MetricCard label="当前在线" value={formatNumber(active)} hint="最近 5 分钟" />
            </div>

            <Panel title="浏览量趋势" hint={days <= 1 ? '按小时' : '按天'}>
              <TrendChart points={data.pageviews} />
            </Panel>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Panel title="页面">
                <Bars points={data.pages} />
              </Panel>
              <Panel title="来源">
                <Bars points={data.referrers} />
              </Panel>
              <Panel title="渠道">
                <Bars points={data.channels} />
              </Panel>
              <Panel title="入口页">
                <Bars points={data.entry} />
              </Panel>
              <Panel title="退出页">
                <Bars points={data.exit} />
              </Panel>
              <Panel title="事件">
                <Bars points={data.events} />
              </Panel>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Panel title="浏览器">
                <Bars points={data.browsers} />
              </Panel>
              <Panel title="操作系统">
                <Bars points={data.oses} />
              </Panel>
              <Panel title="设备">
                <Bars points={data.devices} />
              </Panel>
              <Panel title="屏幕">
                <Bars points={data.screens} />
              </Panel>
              <Panel title="语言">
                <Bars points={data.languages} />
              </Panel>
              <Panel title="国家/地区">
                <Bars points={data.countries} />
              </Panel>
            </div>

            <GoalPanel goals={data.goals} onChanged={reload} />

            <div className="grid gap-4 xl:grid-cols-2">
              <FunnelPanel days={days} />
              <RetentionPanel retention={data.retention} />
            </div>

            <SharePanel shares={data.shares} onChanged={reload} />

            <ExportPanel data={data} />

            <p className="text-[11px] text-gray-600">
              最后更新 {new Date(data.fetchedAt).toLocaleTimeString('zh-CN')} · 时间窗口{' '}
              {new Date(data.range.from).toLocaleString('zh-CN')} 起
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}
