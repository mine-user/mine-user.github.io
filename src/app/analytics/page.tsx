import type { Metadata } from 'next';
import Dashboard from '@/features/analytics/Dashboard';
import { DeploymentBadge } from '@/features/analytics/DeploymentBadge';

export const metadata: Metadata = {
  title: '网站统计 | Mine Analytics',
  description: '类 Umami 的隐私优先网站统计仪表盘',
  robots: { index: false, follow: false },
};

export default function AnalyticsPage() {
  return (
    <>
      <Dashboard />
      {/* 双部署适配检测结果：本机数据 / 服务端聚合，以及降级原因 */}
      <DeploymentBadge />
    </>
  );
}
