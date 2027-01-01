import type { Metadata } from 'next';
import Link from 'next/link';

import { BlogShell } from '@/features/blog/components/blog-shell';
import { TAXONOMY, formatShortDate, pickPosts, postHref } from '@/features/blog/lib/content';
import { SITE_NAME, SITE_URL } from '@/config/site';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: `归档 · ${SITE_NAME}`,
  description: '按年份浏览全部文章。',
  alternates: { canonical: `${SITE_URL}/blog/archives/` },
};

export default function ArchivePage() {
  return (
    <BlogShell active="archives">
      <section className="pb-8 pt-2">
        <h1 className="text-3xl font-bold tracking-tight text-[#ecf6ff]">归档</h1>
        <p className="mt-3 text-sm text-white/45">
          按年份整理，共 {TAXONOMY.archives.reduce((sum, year) => sum + year.count, 0)} 篇。
        </p>
      </section>

      <div className="flex flex-col gap-8">
        {TAXONOMY.archives.map((group) => (
          <section key={group.year}>
            <h2 className="mb-3 flex items-baseline gap-2 text-sm font-bold text-[#ecf6ff]">
              {group.year}
              <span className="text-xs font-normal text-white/25">{group.count} 篇</span>
            </h2>
            <ul className="border-l border-white/[0.08] pl-4">
              {pickPosts(group.slugs).map((post) => (
                <li key={post.slug} className="relative py-1.5">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[1.32rem] top-3.5 size-1.5 rounded-full bg-[#37eff9]/40"
                  />
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <time dateTime={post.date} className="text-xs text-white/30">
                      {formatShortDate(post.date).slice(5)}
                    </time>
                    <Link
                      href={postHref(post.slug)}
                      className="text-sm text-white/60 transition-colors hover:text-[#a5f3ff]"
                    >
                      {post.title}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </BlogShell>
  );
}
