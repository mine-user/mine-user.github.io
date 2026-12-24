import type { Metadata } from 'next';
import Dashboard from '@/features/analytics/Dashboard';
import { ServerDashboard } from '@/features/analytics/ServerDashboard';
import { DeploymentBadge } from '@/features/analytics/DeploymentBadge';
import { SITE_ANALYTICS_SERVER_ENABLED } from '@/config/site/analytics';

export const metadata: Metadata = {
  title: '网站统计 | Mine Analytics',
  description: '类 Umami 的隐私优先网站统计仪表盘',
  robots: { index: false, follow: false },
};

export default function AnalyticsPage() {
  return (
    <>
      {/* 接了自建统计服务就看服务端聚合（跨访客口径）；没接则退回本机 localStorage 版 */}
      {SITE_ANALYTICS_SERVER_ENABLED ? <ServerDashboard /> : <Dashboard />}
      {/* 双部署适配检测结果：本机数据 / 服务端聚合，以及降级原因 */}
      <DeploymentBadge />
    </>
  );
}
