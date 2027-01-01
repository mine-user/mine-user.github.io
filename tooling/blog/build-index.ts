/**
 * 博客内容编译脚本：Markdown → 静态 JSON。
 *
 * 用法：
 *   bun tooling/blog/build-index.ts            # 编译 content/blog/** 到 src/generated/blog
 *   bun tooling/blog/build-index.ts --check    # 只校验，不写产物（CI 用）
 *
 * 为什么在构建期做完：站点是 GitHub Pages 静态导出，没有运行时可以做 Markdown 渲染；
 * 同时首屏体积是本站硬指标，remark / shiki 都不该进浏览器 bundle。产物只有 JSON + HTML 片段。
 *
 * 约定（content/blog/）：
 *   *.md              文章，文件名即 slug，可用 frontmatter 的 abbrlink 覆盖
 *   frontmatter       见下方 PostFrontmatter；title / date 缺失直接让构建失败
 *
 * 产物（src/generated/blog/，不进仓库）：
 *   posts/<slug>.json   { slug, meta, html, toc, readingTime, wordCount }
 *   index.json          全部文章 meta（按置顶 + 时间排序）
 *   taxonomy.json       tags / categories / archives 聚合
 *   build-meta.json     { generatedAt, count }
 */
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import matter from 'gray-matter';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { createHighlighter, type Highlighter } from 'shiki';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SOURCE_DIR = path.resolve(ROOT, 'content/blog');
const OUT_DIR = path.resolve(ROOT, 'src/generated/blog');
const CHECK_ONLY = process.argv.includes('--check');

/** 高亮主题：与站点深色底对齐，不用 GitHub 的亮色系 */
const SHIKI_THEME = 'github-dark-default';
const SHIKI_LANGS = [
  'bash',
  'css',
  'diff',
  'html',
  'javascript',
  'json',
  'jsx',
  'markdown',
  'tsx',
  'typescript',
  'yaml',
] as const;

interface PostFrontmatter {
  title?: string;
  date?: string | Date;
  updated?: string | Date;
  description?: string;
  tags?: string[];
  categories?: string[];
  cover?: string;
  sticky?: number | boolean;
  toc?: boolean;
  copyright?: boolean;
  draft?: boolean;
  abbrlink?: string;
}

interface PostMeta {
  slug: string;
  title: string;
  date: string;
  updated: string;
  description: string;
  tags: string[];
  categories: string[];
  cover: string | null;
  sticky: number;
  toc: boolean;
  copyright: boolean;
  readingTime: number;
  wordCount: number;
}

interface TocItem {
  depth: number;
  id: string;
  text: string;
}

const failures: string[] = [];

function fail(file: string, message: string): void {
  failures.push(`${path.relative(ROOT, file)}: ${message}`);
}

/** 日期统一成 ISO 字符串：静态产物里不能出现 Date 对象，跨构建比 diff 也不稳定 */
function toIso(value: string | Date | undefined, file: string, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    fail(file, `frontmatter.${field} 不是合法日期：${String(value)}`);
    return null;
  }
  return date.toISOString();
}

/** 标题锚点：自己生成而不用 rehype-slug，是为了让 TOC 与正文用同一个 id 来源 */
function createSlugger() {
  const seen = new Map<string, number>();
  return (text: string): string => {
    const base =
      text
        .trim()
        .toLowerCase()
        .replace(/[\s]+/g, '-')
        .replace(/[^\p{L}\p{N}-]+/gu, '')
        .replace(/-{2,}/g, '-')
        .replace(/^-|-$/g, '') || 'section';
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}

/** 阅读时长与字数：中文按 400 字/分，英文按 220 词/分，混排时分别计时再相加 */
function countReading(content: string): { wordCount: number; readingTime: number } {
  const text = content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]\([^)]*\)/g, ' ');
  const cjk = (text.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z0-9_]+/g) ?? []).length;
  const wordCount = cjk + latin;
  const minutes = cjk / 400 + latin / 220;
  return { wordCount, readingTime: Math.max(1, Math.round(minutes)) };
}

/** 摘要兜底：frontmatter 没写时取正文第一段，去掉行内标记 */
function firstParagraph(content: string): string {
  const blocks = content.split(/\n{2,}/);
  for (const block of blocks) {
    const line = block.trim();
    if (!line || line.startsWith('#') || line.startsWith('```') || line.startsWith('!')) continue;
    return line
      .replace(/[*_`>#]/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .trim()
      .slice(0, 120);
  }
  return '';
}

async function buildHighlighter(): Promise<Highlighter> {
  return createHighlighter({ themes: [SHIKI_THEME], langs: [...SHIKI_LANGS] });
}

async function compilePost(
  file: string,
  highlighter: Highlighter,
): Promise<{ meta: PostMeta; html: string; toc: TocItem[]; draft: boolean } | null> {
  const raw = await readFile(file, 'utf8');
  const { data, content } = matter(raw);
  const frontmatter = data as PostFrontmatter;

  if (!frontmatter.title || typeof frontmatter.title !== 'string') {
    fail(file, '缺少 title');
    return null;
  }
  const date = toIso(frontmatter.date, file, 'date');
  if (!date) {
    fail(file, '缺少 date（或格式不合法）');
    return null;
  }

  const slug = (frontmatter.abbrlink ?? path.basename(file, '.md')).trim();
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(slug)) {
    fail(file, `slug 只允许字母、数字与连字符：${slug}`);
    return null;
  }

  const parser = unified().use(remarkParse).use(remarkGfm);
  const tree = parser.parse(content);

  // 标题锚点写进 hProperties，TOC 用同一份结果，正文与目录不会对不上
  const slugify = createSlugger();
  const toc: TocItem[] = [];
  visit(tree, 'heading', (node) => {
    const text = node.children
      .map((child) => ('value' in child ? child.value : ''))
      .join('')
      .trim();
    if (!text) return;
    const id = slugify(text);
    node.data = { ...node.data, hProperties: { id } };
    if (node.depth >= 2 && node.depth <= 3) toc.push({ depth: node.depth, id, text });
  });

  // 代码块在 mdast 阶段就换成高亮后的 HTML：remark-rehype 之后拿到的是 hast，处理起来更绕
  visit(tree, 'code', (node) => {
    const lang = (node.lang ?? 'text').toLowerCase();
    const supported = (SHIKI_LANGS as readonly string[]).includes(lang);
    const highlighted = highlighter.codeToHtml(node.value, {
      lang: supported ? lang : 'text',
      theme: SHIKI_THEME,
    });
    // 换成 raw HTML 节点，交给 rehype 原样透传（allowDangerousHtml）
    Object.assign(node, { type: 'html', value: highlighted, lang: undefined, meta: undefined });
  });

  const processor = unified()
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeStringify, { allowDangerousHtml: true });
  const html = processor.stringify(await processor.run(tree));

  const { wordCount, readingTime } = countReading(content);
  const meta: PostMeta = {
    slug,
    title: frontmatter.title.trim(),
    date,
    updated: toIso(frontmatter.updated, file, 'updated') ?? date,
    description: (frontmatter.description ?? firstParagraph(content)).trim(),
    tags: normalizeList(frontmatter.tags),
    categories: normalizeList(frontmatter.categories),
    cover: typeof frontmatter.cover === 'string' && frontmatter.cover ? frontmatter.cover : null,
    sticky: Number(frontmatter.sticky ?? 0) || 0,
    toc: frontmatter.toc !== false,
    copyright: frontmatter.copyright !== false,
    readingTime,
    wordCount,
  };

  return { meta, html, toc, draft: frontmatter.draft === true };
}

function normalizeList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(/[,，]/).map((item) => item.trim()).filter(Boolean);
  return [];
}

async function collectFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await collectFiles(full)));
    else if (entry.isFile() && entry.name.endsWith('.md')) files.push(full);
  }
  return files;
}

async function main(): Promise<void> {
  const started = Date.now();
  let files: string[] = [];
  try {
    files = (await collectFiles(SOURCE_DIR)).sort();
  } catch {
    console.error(`[blog] 找不到内容目录：${path.relative(ROOT, SOURCE_DIR)}`);
    process.exit(1);
  }
  if (files.length === 0) {
    console.error('[blog] content/blog 下没有任何 .md —— 拒绝生成空博客');
    process.exit(1);
  }

  const highlighter = await buildHighlighter();
  const posts: PostMeta[] = [];
  const details: Array<{ meta: PostMeta; html: string; toc: TocItem[] }> = [];
  const seenSlugs = new Map<string, string>();

  for (const file of files) {
    const compiled = await compilePost(file, highlighter);
    if (!compiled) continue;
    const previous = seenSlugs.get(compiled.meta.slug);
    if (previous) {
      fail(file, `slug 与其他文章重复（${path.relative(ROOT, previous)}）：${compiled.meta.slug}`);
      continue;
    }
    seenSlugs.set(compiled.meta.slug, file);
    if (compiled.draft) continue;
    posts.push(compiled.meta);
    details.push(compiled);
  }

  if (failures.length > 0) {
    console.error(`[blog] ${failures.length} 处内容错误，构建中止：`);
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }

  // 排序：置顶权重降序 → 创建时间降序（与主题的 sticky 语义一致）
  const sorted = [...posts].sort((a, b) => {
    if (b.sticky !== a.sticky) return b.sticky - a.sticky;
    return a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug);
  });

  const tagMap = new Map<string, string[]>();
  const categoryMap = new Map<string, string[]>();
  const archiveMap = new Map<string, string[]>();
  for (const post of sorted) {
    for (const tag of post.tags) tagMap.set(tag, [...(tagMap.get(tag) ?? []), post.slug]);
    for (const category of post.categories) {
      categoryMap.set(category, [...(categoryMap.get(category) ?? []), post.slug]);
    }
    const year = post.date.slice(0, 4);
    archiveMap.set(year, [...(archiveMap.get(year) ?? []), post.slug]);
  }

  const taxonomy = {
    tags: [...tagMap.entries()]
      .map(([name, slugs]) => ({ name, count: slugs.length, slugs }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    categories: [...categoryMap.entries()]
      .map(([name, slugs]) => ({ name, count: slugs.length, slugs }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    archives: [...archiveMap.entries()]
      .map(([year, slugs]) => ({ year, count: slugs.length, slugs }))
      .sort((a, b) => b.year.localeCompare(a.year)),
  };

  if (CHECK_ONLY) {
    console.log(`[blog] 校验通过：${sorted.length} 篇，${tagMap.size} 个标签，${categoryMap.size} 个分类`);
    return;
  }

  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(path.join(OUT_DIR, 'posts'), { recursive: true });
  for (const detail of details) {
    await writeFile(
      path.join(OUT_DIR, 'posts', `${detail.meta.slug}.json`),
      `${JSON.stringify(detail, null, 2)}\n`,
      'utf8',
    );
  }
  await writeFile(path.join(OUT_DIR, 'index.json'), `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
  await writeFile(path.join(OUT_DIR, 'taxonomy.json'), `${JSON.stringify(taxonomy, null, 2)}\n`, 'utf8');
  // 每篇一个动态 import：详情页只加载自己那篇的 JSON，不会把全部正文打进同一 chunk
  const registry = [
    '/**',
    ' * 由 tooling/blog/build-index.ts 生成，不要手改。',
    ' * 用「按 slug 的工厂函数」而不是一次性 map：Turbopack 会给每个 import 单独切 chunk，',
    ' * 文章多了以后列表页与详情页也不会互相拖累。',
    ' */',
    "import type { PostDetail } from '@/features/blog/lib/types';",
    '',
    'export const POST_LOADERS: Record<string, () => Promise<PostDetail>> = {',
    ...sorted.map(
      (post) =>
        `  '${post.slug}': () => import('./posts/${post.slug}.json').then((mod) => mod.default as unknown as PostDetail),`,
    ),
    '};',
    '',
  ].join('\n');
  await writeFile(path.join(OUT_DIR, 'registry.ts'), registry, 'utf8');
  await writeFile(
    path.join(OUT_DIR, 'build-meta.json'),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), count: sorted.length }, null, 2)}\n`,
    'utf8',
  );

  const bytes = details.reduce((sum, detail) => sum + detail.html.length, 0);
  console.log(
    `[blog] ${sorted.length} 篇 → ${path.relative(ROOT, OUT_DIR)}（正文 HTML ${(bytes / 1024).toFixed(1)} KB，${Date.now() - started} ms）`,
  );
}

await main();
