import { execFileSync } from 'node:child_process';

/**
 * 站点内容的机器可读日期（sitemap 的 `<lastmod>` 与 JSON-LD 的 `dateModified` 共用）。
 *
 * 静态导出没有服务端运行时，日期只能在构建期确定。这里取 git 提交时间而不是
 * `new Date()`：内容真的改了时间才前进，纯文档/CI 配置提交不会把全站标成「刚更新」。
 * 构建环境拿不到 git（例如从压缩包构建、镜像里没有 .git）时退回构建当天，
 * 保证字段始终存在——搜索引擎更在意「有」而不是「绝对精确」。
 */

/** 视为「内容」的路径：代码、公开资源与音乐源数据 */
const CONTENT_PATHS = ['src', 'public', 'music-source'];

function gitDates(args: string[]): string[] {
  try {
    const output = execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (!output) return [];
    return output.split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

function toDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return undefined;
  return date.toISOString().slice(0, 10);
}

const today = new Date().toISOString().slice(0, 10);

/** 内容最近一次更新的日期（YYYY-MM-DD） */
export const SITE_CONTENT_UPDATED_AT =
  toDate(gitDates(['log', '-1', '--format=%aI', '--', ...CONTENT_PATHS])[0]) ?? today;

const ALL_CONTENT_DATES = gitDates(['log', '--format=%aI', '--', ...CONTENT_PATHS]);

/** 内容最早一次提交的日期（YYYY-MM-DD）；拿不到时与更新日期一致 */
export const SITE_CONTENT_CREATED_AT =
  toDate(ALL_CONTENT_DATES[ALL_CONTENT_DATES.length - 1]) ?? SITE_CONTENT_UPDATED_AT;
