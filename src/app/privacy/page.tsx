import type { Metadata } from 'next';
import Link from 'next/link';

import { SITE_NAME, SITE_URL } from '@/config/site';
import {
  PRIVACY_UPDATED_AT,
  PrivacySections,
} from '@/features/privacy/content';

export const metadata: Metadata = {
  title: '隐私政策',
  description: `${SITE_NAME}的隐私政策：这个站点收集什么、不收集什么，以及你可以怎么退出统计。`,
  // trailingSlash: true，规范地址带尾斜杠；不写斜杠会和 GitHub Pages 的 301 不一致
  alternates: { canonical: '/privacy/' },
};

/**
 * 隐私政策的独立页面。
 *
 * 正文在 features/privacy/content，首页页脚的「隐私政策」用同一个数据源出弹窗；
 * 这一页保留给直接访问、搜索引擎与需要引用的场合。
 */
export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-[#15161a] px-6 py-12 text-white/80">
      <div className="mx-auto w-full max-w-[46rem]">
        <nav className="mb-8 text-sm">
          <Link href="/" className="text-[#0295e5] hover:underline">
            ← 返回首页
          </Link>
        </nav>

        <h1 className="font-playful text-3xl tracking-wide text-white/90">隐私政策</h1>
        <p className="mt-2 text-sm text-white/45">
          适用于 {SITE_URL}，最近更新：{PRIVACY_UPDATED_AT}
        </p>

        <PrivacySections className="mt-8" />
      </div>
    </div>
  );
}
