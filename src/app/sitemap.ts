import type { MetadataRoute } from 'next';

import { POSTS } from '@/features/blog/lib/content';
import { SITE_URL } from '@/config/site';
import { SITE_CONTENT_UPDATED_AT } from '@/lib/site-dates';
import { SITE_SOCIAL_IMAGE } from '@/config/site/assets';

// output: 'export'（GitHub Pages，见 next.config.ts 的静态导出开关）要求显式声明静态化
export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  // 文章详情用各自的「最后修改时间」：全站共用一个时间戳，爬虫看不出哪篇真的更新过
  const posts: MetadataRoute.Sitemap = POSTS.map((post) => ({
    url: `${SITE_URL}/blog/${post.slug}/`,
    lastModified: post.updated,
    changeFrequency: 'yearly',
    priority: 0.7,
  }));

  return [
    {
      url: SITE_URL,
      // sitemap 里带 lastmod，爬虫才知道内容何时真的变过；取值见 src/lib/site-dates.ts
      lastModified: SITE_CONTENT_UPDATED_AT,
      changeFrequency: 'monthly',
      priority: 1,
      images: [`${SITE_URL}${SITE_SOCIAL_IMAGE.path}`],
    },
    {
      url: `${SITE_URL}/blog/`,
      lastModified: POSTS[0]?.updated ?? SITE_CONTENT_UPDATED_AT,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    ...posts,
    {
      url: `${SITE_URL}/blog/archives/`,
      lastModified: SITE_CONTENT_UPDATED_AT,
      changeFrequency: 'weekly',
      priority: 0.5,
    },
  ];
}
