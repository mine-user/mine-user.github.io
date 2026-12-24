import type { Metadata } from 'next';
import dynamic from 'next/dynamic';

const Dashboard = dynamic(() => import('@/features/analytics/Dashboard'), {
  ssr: false,
});

export const metadata: Metadata = {
  title: '网站统计 | Mine Analytics',
  description: '类 Umami 的隐私优先网站统计仪表盘',
  robots: { index: false, follow: false },
};

export default function AnalyticsPage() {
  return <Dashboard />;
}
