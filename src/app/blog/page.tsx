import type { Metadata } from 'next';

import { BlogAside } from '@/features/blog/components/blog-aside';
import { BlogShell } from '@/features/blog/components/blog-shell';
import { PostCard } from '@/features/blog/components/post-card';
import { BLOG_STATS, POSTS } from '@/features/blog/lib/content';
import { SITE_BASE_PATH, SITE_NAME, SITE_URL } from '@/config/site';

export const dynamic = 'force-static';

const TITLE = '文章';
const DESCRIPTION =
  '记录 Web 开发、静态站点部署、性能与工程化实践。每一篇都是这个站点的一部分：内容、缓存与首屏预算。';

export const metadata: Metadata = {
  title: `${TITLE} · ${SITE_NAME}`,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/blog/` },
  openGraph: {
    type: 'website',
    title: `${TITLE} · ${SITE_NAME}`,
    description: DESCRIPTION,
    url: `${SITE_URL}/blog/`,
  },
};

export default function BlogIndexPage() {
  const [featured, ...rest] = POSTS;
  return (
    <BlogShell active="posts">
      <section className="pb-8 pt-2">
        <p className="mb-3 text-xs tracking-[0.2em] text-[#37eff9]/60">BLOG</p>
        <h1 className="text-3xl font-bold tracking-tight text-[#ecf6ff] sm:text-4xl">文章</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/45">{DESCRIPTION}</p>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-white/30">
          <span>{BLOG_STATS.posts} 篇文章</span>
          <span>{BLOG_STATS.categories} 个分类</span>
          <span>{BLOG_STATS.tags} 个标签</span>
          <a href={`${SITE_BASE_PATH}/blog/rss.xml`} className="transition-colors hover:text-white/70">
            RSS 订阅
          </a>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          {featured ? <PostCard post={featured} /> : null}
          {rest.map((post) => (
            <PostCard key={post.slug} post={post} />
          ))}
        </div>
        <div className="hidden lg:block">
          <div className="sticky top-24">
            <BlogAside />
          </div>
        </div>
      </div>

      <div className="mt-8 lg:hidden">
        <BlogAside />
      </div>
    </BlogShell>
  );
}
