import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { BlogAside } from '@/features/blog/components/blog-aside';
import { BlogShell } from '@/features/blog/components/blog-shell';
import { PostCard } from '@/features/blog/components/post-card';
import { Prose } from '@/features/blog/components/prose';
import { Toc } from '@/features/blog/components/toc';
import {
  POSTS,
  categoryHref,
  formatDate,
  postHref,
  relatedPosts,
  tagHref,
} from '@/features/blog/lib/content';
import type { PostDetail } from '@/features/blog/lib/types';
import { POST_LOADERS } from '@/generated/blog/registry';
import { SITE_AUTHOR_NAME, SITE_NAME, SITE_URL } from '@/config/site';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return POSTS.map((post) => ({ slug: post.slug }));
}

type PageProps = { params: Promise<{ slug: string }> };

const loadDetail = async (slug: string): Promise<PostDetail | null> => {
  const loader = POST_LOADERS[slug];
  if (!loader) return null;
  return loader();
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const detail = await loadDetail(slug);
  if (!detail) return {};
  const { meta } = detail;
  return {
    title: `${meta.title} · ${SITE_NAME}`,
    description: meta.description,
    alternates: { canonical: `${SITE_URL}/blog/${meta.slug}/` },
    openGraph: {
      type: 'article',
      title: meta.title,
      description: meta.description,
      url: `${SITE_URL}/blog/${meta.slug}/`,
      publishedTime: meta.date,
      modifiedTime: meta.updated,
      tags: meta.tags,
    },
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const detail = await loadDetail(slug);
  if (!detail) notFound();

  const { meta, html, toc } = detail;
  const index = POSTS.findIndex((post) => post.slug === meta.slug);
  const older = index >= 0 ? POSTS[index + 1] : undefined;
  const newer = index > 0 ? POSTS[index - 1] : undefined;
  const related = relatedPosts(meta, 3);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: meta.title,
    description: meta.description,
    datePublished: meta.date,
    dateModified: meta.updated,
    author: { '@type': 'Person', name: SITE_AUTHOR_NAME },
    publisher: { '@type': 'Person', name: SITE_AUTHOR_NAME },
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${SITE_URL}/blog/${meta.slug}/` },
    keywords: meta.tags.join(','),
    inLanguage: 'zh-CN',
  };

  return (
    <BlogShell active="posts">
      <article className="pt-2">
        <header className="mb-10 border-b border-white/[0.06] pb-8">
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-white/40">
            {meta.categories.map((name) => (
              <Link
                key={name}
                href={categoryHref(name)}
                className="rounded-full border border-[#0295e5]/30 bg-[#0295e5]/10 px-2 py-0.5 text-[#8fd0ff] transition-colors hover:border-[#0295e5]/60"
              >
                {name}
              </Link>
            ))}
            <time dateTime={meta.date}>{formatDate(meta.date)}</time>
            <span aria-hidden="true">·</span>
            <span>{meta.readingTime} 分钟读完</span>
            <span aria-hidden="true">·</span>
            <span>{meta.wordCount} 字</span>
          </div>

          <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight text-[#ecf6ff] sm:text-4xl">
            {meta.title}
          </h1>
          {meta.description && (
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/45">{meta.description}</p>
          )}
        </header>

        <div className="grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1fr)_14rem] xl:gap-12">
          <div className="min-w-0">
            <Prose html={html} />

            {meta.copyright && (
              <footer className="mt-12 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-xs leading-relaxed text-white/35">
                本文由 {SITE_AUTHOR_NAME} 撰写，采用 AGPL-3.0 许可发布。转载请注明作者与原文地址：
                <Link
                  href={postHref(meta.slug)}
                  className="break-all text-[#7cd6ff]/80 transition-colors hover:text-[#b6e9ff]"
                >
                  {`${SITE_URL}/blog/${meta.slug}/`}
                </Link>
              </footer>
            )}

            <nav aria-label="上下篇" className="mt-8 grid gap-3 sm:grid-cols-2">
              {older ? (
                <Link
                  href={postHref(older.slug)}
                  className="group rounded-xl border border-white/[0.06] p-4 transition-colors hover:border-[#37eff9]/25"
                >
                  <span className="text-[11px] text-white/30">上一篇</span>
                  <span className="mt-1 line-clamp-2 block text-sm text-white/65 transition-colors group-hover:text-[#a5f3ff]">
                    {older.title}
                  </span>
                </Link>
              ) : (
                <span aria-hidden="true" />
              )}
              {newer ? (
                <Link
                  href={postHref(newer.slug)}
                  className="group rounded-xl border border-white/[0.06] p-4 text-right transition-colors hover:border-[#37eff9]/25"
                >
                  <span className="text-[11px] text-white/30">下一篇</span>
                  <span className="mt-1 line-clamp-2 block text-sm text-white/65 transition-colors group-hover:text-[#a5f3ff]">
                    {newer.title}
                  </span>
                </Link>
              ) : (
                <span aria-hidden="true" />
              )}
            </nav>

            {related.length > 0 && (
              <section className="mt-12">
                <h2 className="mb-4 text-xs font-bold tracking-wider text-white/35">相关推荐</h2>
                <div className="flex flex-col gap-3">
                  {related.map((post) => (
                    <PostCard key={post.slug} post={post} compact />
                  ))}
                </div>
              </section>
            )}
          </div>

          <div className="hidden xl:block">
            <div className="sticky top-24 flex flex-col gap-6">
              {meta.toc && toc.length > 0 && <Toc items={toc} />}
              <div className="flex flex-wrap gap-1.5">
                {meta.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={tagHref(tag)}
                    className="rounded-md px-1.5 py-0.5 text-[11px] text-white/35 transition-colors hover:bg-white/[0.06] hover:text-[#a5f3ff]"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 xl:hidden">
          <BlogAside />
        </div>
      </article>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
    </BlogShell>
  );
}
