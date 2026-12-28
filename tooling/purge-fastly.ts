#!/usr/bin/env bun
/**
 * 部署后刷新 Fastly 缓存。
 *
 * 站点当前生产边缘仍是腾讯云 EdgeOne；这个脚本只作为可选的 Fastly 接入/
 * 备用边缘刷新链路。未配置 FASTLY_API_TOKEN 时跳过，避免工作流因缺少密钥失败。
 *
 * Fastly URL purge 接口：
 *   POST https://api.fastly.com/purge/<url-encoded-full-url>
 *   Header: Fastly-Key: <api-token>
 *
 * 用法：
 *   FASTLY_API_TOKEN=… bun run tooling/purge-fastly.ts \
 *     --base https://www.zhang-wentao.tech,https://zhang-wentao.tech \
 *     --paths-file purge-paths.txt
 *
 * 参数：
 *   --base        站点根地址（必填，可逗号分隔多个）。
 *   --paths-file  相对路径清单，一行一个。
 *   --extra       额外固定路径，默认 sw.js,service-worker/sw.js,manifest.webmanifest。
 *   --soft        使用 Fastly Soft Purge（标记过期，而不是立即硬删除）。
 *   --concurrency 并发请求数，默认 4。
 *   --dry-run     只打印将要刷新的 URL。
 */

import { readFileSync } from 'node:fs';

const API_BASE = 'https://api.fastly.com';
const DEFAULT_EXTRA = 'sw.js,service-worker/sw.js,manifest.webmanifest';

/** 'index.html' → '/'，'posts/a/index.html' → '/posts/a/'，其它文件按原路径。 */
export function toUrl(base: string, path: string): string {
  const clean = path.trim().replace(/^\.?\//, '');
  if (clean === '' || clean === 'index.html') return `${base}/`;
  if (clean.endsWith('/index.html')) {
    return `${base}/${clean.slice(0, -'index.html'.length)}`;
  }
  return `${base}/${clean}`;
}

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      out[key] = 'true';
    } else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

interface PurgeResponse {
  status?: string;
  id?: string;
  detail?: string;
  title?: string;
}

async function purgeUrl(url: string, token: string, soft: boolean): Promise<string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Fastly-Key': token,
  };
  if (soft) headers['Fastly-Soft-Purge'] = '1';

  const response = await fetch(`${API_BASE}/purge/${encodeURIComponent(url)}`, {
    method: 'POST',
    headers,
  });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`Fastly purge HTTP ${response.status} for ${url}: ${text.slice(0, 300)}`);
  }

  let parsed: PurgeResponse = {};
  try {
    parsed = text ? (JSON.parse(text) as PurgeResponse) : {};
  } catch {
    throw new Error(`Fastly purge 响应不是 JSON：${text.slice(0, 200)}`);
  }

  if (parsed.status && parsed.status !== 'ok') {
    throw new Error(
      `Fastly purge 失败 for ${url}: ${parsed.title ?? parsed.status} ${parsed.detail ?? ''}`,
    );
  }

  return parsed.id ?? '-';
}

async function runPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>) {
  let index = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index];
      index += 1;
      await worker(current);
    }
  });
  await Promise.all(runners);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const token = process.env.FASTLY_API_TOKEN ?? process.env.FASTLY_TOKEN ?? '';

  if (token === '') {
    console.log('[purge-fastly] 未配置 FASTLY_API_TOKEN，跳过 Fastly 刷新');
    return;
  }

  const bases = (args.base ?? '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (bases.length === 0) {
    throw new Error('缺少 --base（站点根地址，例如 https://www.example.com；多个用英文逗号分隔）');
  }

  const fromFile = args['paths-file']
    ? readFileSync(args['paths-file'], 'utf8').split(/\r?\n/)
    : [];
  const extra = (args.extra ?? DEFAULT_EXTRA)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  const paths = [...fromFile, ...extra]
    .map((path) => path.trim())
    .filter((path) => path !== '' && !path.startsWith('#'));

  const urls = Array.from(
    new Set(
      paths.flatMap((path) =>
        path.startsWith('http') ? [path] : bases.map((base) => toUrl(base, path)),
      ),
    ),
  );

  if (urls.length === 0) {
    console.log('[purge-fastly] 没有待刷新 URL，跳过');
    return;
  }

  const soft = args.soft === 'true';
  const concurrency = Math.max(1, Number(args.concurrency ?? '4') || 4);
  console.log(
    `[purge-fastly] 域名 ${bases.join(' ')}，待刷新 ${urls.length} 个 URL，模式：${soft ? 'soft' : 'hard'}，并发 ${concurrency}`,
  );

  if (args['dry-run'] === 'true') {
    urls.forEach((url) => console.log(`  ${url}`));
    return;
  }

  let done = 0;
  await runPool(urls, concurrency, async (url) => {
    const purgeId = await purgeUrl(url, token, soft);
    done += 1;
    console.log(`[purge-fastly] ${done}/${urls.length} ${url} -> ${purgeId}`);
  });

  console.log(`[purge-fastly] 刷新任务提交完成，共 ${done} 个 URL`);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
