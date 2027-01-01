import Link from 'next/link';

import { SITE_AUTHOR_NAME, SITE_BASE_PATH, SITE_JOB_TITLE, SITE_SOCIAL_LINKS } from '@/config/site';

import {
  BLOG_STATS,
  POSTS,
  TAXONOMY,
  categoryHref,
  formatShortDate,
  postHref,
  tagHref,
} from '../lib/content';

/** 侧栏：作者、最近文章、分类、标签。信息密度对齐安知鱼主题，但只保留四张卡 */
export function BlogAside() {
  const recent = POSTS.slice(0, 5);
  return (
    <aside className="flex flex-col gap-4">
      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-5">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-full bg-gradient-to-br from-[#37eff9]/25 to-[#0295e5]/25 text-base font-bold text-[#a5f3ff]">
            {SITE_AUTHOR_NAME.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[#ecf6ff]">{SITE_AUTHOR_NAME}</p>
            <p className="truncate text-xs text-white/40">{SITE_JOB_TITLE}</p>
          </div>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-white/45">
          记录 Web 开发、静态站点部署与工程化实践。{BLOG_STATS.posts} 篇文章，{BLOG_STATS.tags} 个标签。
        </p>
        <div className="mt-4 flex gap-2">
          <a
            href={SITE_SOCIAL_LINKS.github}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-white/[0.08] px-2.5 py-1 text-xs text-white/55 transition-colors hover:border-[#37eff9]/30 hover:text-white"
          >
            GitHub
          </a>
          <Link
            href={`${SITE_BASE_PATH}/blog/rss.xml`}
            className="rounded-lg border border-white/[0.08] px-2.5 py-1 text-xs text-white/55 transition-colors hover:border-[#37eff9]/30 hover:text-white"
          >
            RSS
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h2 className="mb-3 text-xs font-bold tracking-wider text-white/35">最近文章</h2>
        <ul className="space-y-2.5">
          {recent.map((post) => (
            <li key={post.slug} className="text-sm leading-snug">
              <Link
                href={postHref(post.slug)}
                className="line-clamp-2 text-white/60 transition-colors hover:text-[#a5f3ff]"
              >
                {post.title}
              </Link>
              <time dateTime={post.date} className="mt-1 block text-[11px] text-white/25">
                {formatShortDate(post.date)}
              </time>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h2 className="mb-3 text-xs font-bold tracking-wider text-white/35">分类</h2>
        <ul className="flex flex-wrap gap-1.5">
          {TAXONOMY.categories.map((category) => (
            <li key={category.name}>
              <Link
                href={categoryHref(category.name)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/[0.04] px-2.5 py-1 text-xs text-white/55 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                {category.name}
                <span className="text-white/25">{category.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h2 className="mb-3 text-xs font-bold tracking-wider text-white/35">标签</h2>
        <ul className="flex flex-wrap gap-1.5">
          {TAXONOMY.tags.map((tag) => (
            <li key={tag.name}>
              <Link
                href={tagHref(tag.name)}
                className="inline-block rounded-md px-1.5 py-0.5 text-xs text-white/40 transition-colors hover:bg-white/[0.06] hover:text-[#a5f3ff]"
              >
                #{tag.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
