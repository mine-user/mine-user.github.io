import { SITE_BASE_PATH } from '@/config/site';

import indexData from '@/generated/blog/index.json';
import taxonomyData from '@/generated/blog/taxonomy.json';

import type { PostMeta, Taxonomy, TaxonomyEntry } from './types';

/**
 * 博客数据入口。
 *
 * 两份 JSON 由 `bun run blog:index` 在构建前生成，页面只做只读消费；
 * 因此不要在客户端组件里 import 本模块 —— 列表页与详情页都是 RSC。
 */
export const POSTS = indexData as PostMeta[];
export const TAXONOMY = taxonomyData as unknown as Taxonomy;

export const BLOG_BASE = `${SITE_BASE_PATH}/blog`;

/** 站内链接统一带尾斜杠：静态导出按目录落盘，不带斜杠会多一跳 308 */
export const postHref = (slug: string): string => `${BLOG_BASE}/${slug}/`;
export const tagHref = (tag: string): string => `${BLOG_BASE}/tags/${encodeURIComponent(tag)}/`;
export const categoryHref = (name: string): string =>
  `${BLOG_BASE}/categories/${encodeURIComponent(name)}/`;

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const shortDateFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 构建期格式化：静态产物里不要依赖访客时区，否则首屏与卡片日期会不一致 */
export const formatDate = (iso: string): string => dateFormatter.format(new Date(iso));
export const formatShortDate = (iso: string): string =>
  shortDateFormatter.format(new Date(iso)).replace(/\//g, '-');

export const sortByDateDesc = (posts: PostMeta[]): PostMeta[] =>
  [...posts].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

export const pickPosts = (slugs: string[]): PostMeta[] =>
  slugs
    .map((slug) => POSTS.find((post) => post.slug === slug))
    .filter((post): post is PostMeta => Boolean(post));

export const findTaxonomy = (
  list: TaxonomyEntry[],
  name: string,
): TaxonomyEntry | undefined => list.find((entry) => entry.name === name);

export const BLOG_STATS = {
  posts: POSTS.length,
  tags: TAXONOMY.tags.length,
  categories: TAXONOMY.categories.length,
  /** 站点开博月份，用于首页一句话介绍；取最早一篇 */
  since: POSTS.length > 0 ? formatShortDate(POSTS[POSTS.length - 1]!.date) : '',
};

/** 侧栏与相关推荐共用：取标签重合度最高的几篇 */
export function relatedPosts(current: PostMeta, limit = 3): PostMeta[] {
  const scored = POSTS.filter((post) => post.slug !== current.slug).map((post) => {
    const overlap = post.tags.filter((tag) => current.tags.includes(tag)).length;
    const sameCategory = post.categories.some((name) => current.categories.includes(name)) ? 1 : 0;
    return { post, score: overlap * 2 + sameCategory };
  });
  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || (a.post.date < b.post.date ? 1 : -1))
    .slice(0, limit)
    .map((item) => item.post);
}
