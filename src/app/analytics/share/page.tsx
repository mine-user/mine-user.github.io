import type { Metadata } from 'next';
import { ShareReport } from '@/features/analytics/ShareReport';

export const metadata: Metadata = {
  title: '网站统计 · 只读分享 | Mine Analytics',
  description: '凭分享链接查看的只读统计报表',
  // 分享链接本身就是凭据：不让搜索引擎收录，也不传递权重
  robots: { index: false, follow: false, nocache: true },
};

export default function AnalyticsSharePage() {
  return <ShareReport />;
}
