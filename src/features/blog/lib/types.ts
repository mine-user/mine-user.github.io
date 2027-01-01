/** 博客数据结构：与 tooling/blog/build-index.ts 的产物一一对应 */

export interface PostMeta {
  slug: string;
  title: string;
  /** ISO 8601（UTC），展示时统一换算到 Asia/Shanghai */
  date: string;
  updated: string;
  description: string;
  tags: string[];
  categories: string[];
  cover: string | null;
  /** 置顶权重，越大越靠前；0 表示不置顶 */
  sticky: number;
  toc: boolean;
  copyright: boolean;
  readingTime: number;
  wordCount: number;
}

export interface TocItem {
  depth: number;
  id: string;
  text: string;
}

export interface PostDetail {
  meta: PostMeta;
  html: string;
  toc: TocItem[];
}

export interface TaxonomyEntry {
  name: string;
  count: number;
  slugs: string[];
}

export interface TaxonomyYear {
  year: string;
  count: number;
  slugs: string[];
}

export interface Taxonomy {
  tags: TaxonomyEntry[];
  categories: TaxonomyEntry[];
  archives: TaxonomyYear[];
}
