import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { BlogShell } from '@/features/blog/components/blog-shell';
import { PostCard } from '@/features/blog/components/post-card';
import { TAXONOMY, findTaxonomy, pickPosts } from '@/features/blog/lib/content';
import { SITE_NAME, SITE_URL } from '@/config/site';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return TAXONOMY.categories.map((category) => ({ name: category.name }));
}

type PageProps = { params: Promise<{ name: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { name } = await params;
  const decoded = decodeURIComponent(name);
  return {
    title: `分类：${decoded} · ${SITE_NAME}`,
    description: `${decoded} 分类下的全部文章。`,
    alternates: { canonical: `${SITE_URL}/blog/categories/${encodeURIComponent(decoded)}/` },
  };
}

export default async function CategoryPage({ params }: PageProps) {
  const { name } = await params;
  const decoded = decodeURIComponent(name);
  const entry = findTaxonomy(TAXONOMY.categories, decoded);
  if (!entry) notFound();

  const posts = pickPosts(entry.slugs);
  return (
    <BlogShell active="categories">
      <section className="pb-8 pt-2">
        <p className="text-xs tracking-[0.2em] text-[#37eff9]/60">CATEGORY</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#ecf6ff]">{decoded}</h1>
        <p className="mt-3 text-sm text-white/45">共 {posts.length} 篇</p>
      </section>
      <div className="flex flex-col gap-4">
        {posts.map((post) => (
          <PostCard key={post.slug} post={post} />
        ))}
      </div>
    </BlogShell>
  );
}
