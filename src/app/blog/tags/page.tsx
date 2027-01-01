import type { Metadata } from 'next';
import Link from 'next/link';

import { BlogShell } from '@/features/blog/components/blog-shell';
import { TAXONOMY, tagHref } from '@/features/blog/lib/content';
import { SITE_NAME, SITE_URL } from '@/config/site';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: `标签 · ${SITE_NAME}`,
  description: '按标签浏览全部文章。',
  alternates: { canonical: `${SITE_URL}/blog/tags/` },
};

const sizeClass = (count: number): string => {
  if (count >= 3) return 'text-base text-white/75';
  if (count === 2) return 'text-sm text-white/60';
  return 'text-xs text-white/40';
};

export default function TagIndexPage() {
  return (
    <BlogShell active="tags">
      <section className="pb-8 pt-2">
        <h1 className="text-3xl font-bold tracking-tight text-[#ecf6ff]">标签</h1>
        <p className="mt-3 text-sm text-white/45">
          共 {TAXONOMY.tags.length} 个标签，字号表示文章数量。
        </p>
      </section>

      <ul className="flex flex-wrap gap-x-2 gap-y-2">
        {TAXONOMY.tags.map((tag) => (
          <li key={tag.name}>
            <Link
              href={tagHref(tag.name)}
              className={`inline-flex items-center gap-1 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-1.5 transition-colors hover:border-[#37eff9]/25 hover:text-[#a5f3ff] ${sizeClass(tag.count)}`}
            >
              #{tag.name}
              <span className="text-[10px] text-white/25">{tag.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </BlogShell>
  );
}
