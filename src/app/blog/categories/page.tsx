import type { Metadata } from 'next';
import Link from 'next/link';

import { BlogShell } from '@/features/blog/components/blog-shell';
import { TAXONOMY, categoryHref } from '@/features/blog/lib/content';
import { SITE_NAME, SITE_URL } from '@/config/site';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: `分类 · ${SITE_NAME}`,
  description: '按主题浏览全部文章。',
  alternates: { canonical: `${SITE_URL}/blog/categories/` },
};

export default function CategoryIndexPage() {
  return (
    <BlogShell active="categories">
      <section className="pb-8 pt-2">
        <h1 className="text-3xl font-bold tracking-tight text-[#ecf6ff]">分类</h1>
        <p className="mt-3 text-sm text-white/45">按主题浏览，共 {TAXONOMY.categories.length} 个分类。</p>
      </section>

      <ul className="grid gap-3 sm:grid-cols-2">
        {TAXONOMY.categories.map((category) => (
          <li key={category.name}>
            <Link
              href={categoryHref(category.name)}
              className="blog-card flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-5 py-4"
            >
              <span className="text-sm text-white/75">{category.name}</span>
              <span className="text-xs text-white/30">{category.count} 篇</span>
            </Link>
          </li>
        ))}
      </ul>
    </BlogShell>
  );
}
