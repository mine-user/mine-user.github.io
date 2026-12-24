#!/usr/bin/env bun
/**
 * 部署后清理火山引擎 DCDN（全站加速）缓存。
 *
 * 背景：对外形态是 GitHub Pages 静态导出 + 火山 DCDN 回源。`_next/static/**` 带内容
 * 哈希，可以长缓存；HTML 文件名不变、内容每次发版都变，一旦被 DCDN 缓存住，旧页面
 * 就会去要上一版已经被删掉的哈希资源（表现为发版后 404 与「preload 了却没用到」）。
 * 所以每次部署完，把这一版产出的 HTML 按 URL 刷一遍。
 *
 * 调用的接口：全站加速 `CreatePurgePrefetchTask`（Version 2021-04-01，POST
 * https://open.volcengineapi.com），TaskType 为 `refresh_url`。签名按火山引擎
 * HMAC-SHA256 规范自行实现，只依赖 node:crypto，不引入 SDK。
 *
 * 用法：
 *   VOLC_ACCESS_KEY=… VOLC_SECRET_KEY=… bun run tooling/purge-dcdn.ts \
 *     --base https://www.zhang-wentao.tech,https://zhang-wentao.tech --paths-file purge-paths.txt
 *
 * 参数：
 *   --base        站点根地址（必填，可逗号分隔多个，结尾斜杠会被去掉）。www 与裸域是两个
 *                 独立加速域名，而 DCDN 不支持泛域名刷新，只能把每个域名逐个列出来。
 *   --paths-file  相对路径清单，一行一个（通常由 out/ 下的 *.html 生成）
 *   --extra       额外固定路径，逗号分隔；默认 sw.js,service-worker/sw.js,manifest.webmanifest
 *   --batch       单次请求的 URL 上限，默认 100（接口上限 1000，留余量）
 *   --dry-run     只打印将要提交的 URL，不发请求
 */

import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

const DEFAULT_HOST = 'open.volcengineapi.com';
const DEFAULT_REGION = 'cn-beijing';
const DEFAULT_SERVICE = 'dcdn';
const DEFAULT_VERSION = '2021-04-01';
const DEFAULT_ACTION = 'CreatePurgePrefetchTask';
const DEFAULT_EXTRA = 'sw.js,service-worker/sw.js,manifest.webmanifest';

const sha256Hex = (input: string): string => createHash('sha256').update(input).digest('hex');

const hmacHex = (key: string | Buffer, message: string): string =>
  createHmac('sha256', key).update(message).digest('hex');

const hmacBuf = (key: string | Buffer, message: string): Buffer =>
  createHmac('sha256', key).update(message).digest();

/**
 * 派生签名密钥：kDate → kRegion → kService → kSigning。
 * 每一步都用「上一步的原始摘要（Buffer）」当下一步的 HMAC 密钥。文档写成「hex 类型
 * 密钥」，实测必须用二进制摘要 —— 换成十六进制串会算出另一个 kSigning，签名直接 403。
 */
export function deriveSigningKey(
  secret: string,
  shortDate: string,
  region: string = DEFAULT_REGION,
  service: string = DEFAULT_SERVICE,
): Buffer {
  const kDate = hmacBuf(secret, shortDate);
  const kRegion = hmacBuf(kDate, region);
  const kService = hmacBuf(kRegion, service);
  return hmacBuf(kService, 'request');
}

export interface SignOptions {
  accessKey: string;
  secretKey: string;
  /** 形如 20250329T180937Z（UTC，精确到秒） */
  xDate: string;
  body?: string;
  method?: string;
  host?: string;
  region?: string;
  service?: string;
  action?: string;
  version?: string;
}

/** 构造 Authorization 头；签名头固定为 host;x-date（与官方示例一致，出错面最小） */
export function signRequest(options: SignOptions): string {
  const {
    accessKey,
    secretKey,
    xDate,
    body = '',
    method = 'POST',
    host = DEFAULT_HOST,
    region = DEFAULT_REGION,
    service = DEFAULT_SERVICE,
    action = DEFAULT_ACTION,
    version = DEFAULT_VERSION,
  } = options;

  const shortDate = xDate.slice(0, 8);
  const canonicalQuery = `Action=${action}&Version=${version}`;
  // CanonicalHeaders 自身以换行结尾，与 SignedHeaders 之间还会再拼一个换行，
  // 于是规范请求里自然出现一个空行 —— 这正是规范要求的样子。
  const canonicalHeaders = `host:${host}\nx-date:${xDate}\n`;
  const signedHeaders = 'host;x-date';
  const canonicalRequest = [
    method,
    '/',
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    sha256Hex(body),
  ].join('\n');
  const credentialScope = `${shortDate}/${region}/${service}/request`;
  const stringToSign = [
    'HMAC-SHA256',
    xDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');
  const signature = hmacHex(deriveSigningKey(secretKey, shortDate, region, service), stringToSign);

  return (
    `HMAC-SHA256 Credential=${accessKey}/${credentialScope}` +
    `, SignedHeaders=${signedHeaders}, Signature=${signature}`
  );
}

/** X-Date：ISO 8601 的 UTC 时间，精确到秒 */
export function xDateNow(now: Date = new Date()): string {
  return now.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[-:]/g, '');
}

/** 'index.html' → '/'，'posts/a/index.html' → '/posts/a/'，其它文件按原路径 */
export function toUrl(base: string, path: string): string {
  const clean = path.trim().replace(/^\.?\//, '');
  if (clean === '' || clean === 'index.html') return `${base}/`;
  if (clean.endsWith('/index.html')) return `${base}/${clean.slice(0, -'index.html'.length)}`;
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

interface ApiError {
  Code?: string;
  Message?: string;
}

interface ApiResponse {
  ResponseMetadata?: { Error?: ApiError; RequestId?: string };
  Result?: unknown;
}

async function submit(urls: string[], accessKey: string, secretKey: string): Promise<ApiResponse> {
  const body = JSON.stringify({ TaskType: 'refresh_url', Urls: urls });
  const xDate = xDateNow();
  const endpoint = `https://${DEFAULT_HOST}/?Action=${DEFAULT_ACTION}&Version=${DEFAULT_VERSION}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Date': xDate,
      Authorization: signRequest({ accessKey, secretKey, body, xDate }),
    },
    body,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${text}`);

  let parsed: ApiResponse;
  try {
    parsed = JSON.parse(text) as ApiResponse;
  } catch {
    throw new Error(`响应不是 JSON：${text.slice(0, 200)}`);
  }
  const error = parsed.ResponseMetadata?.Error;
  if (error) throw new Error(`接口报错 ${error.Code ?? ''}: ${error.Message ?? ''}`);
  return parsed;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const accessKey = process.env.VOLC_ACCESS_KEY ?? '';
  const secretKey = process.env.VOLC_SECRET_KEY ?? '';

  if (accessKey === '' || secretKey === '') {
    console.log('[purge-dcdn] 未配置 VOLC_ACCESS_KEY / VOLC_SECRET_KEY，跳过 DCDN 刷新');
    return;
  }

  const bases = (args['base'] ?? '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter((item) => item !== '');
  if (bases.length === 0) {
    throw new Error('缺少 --base（站点根地址，例如 https://www.example.com；多个用英文逗号分隔）');
  }

  const fromFile = args['paths-file']
    ? readFileSync(args['paths-file'], 'utf8').split(/\r?\n/)
    : [];
  const extra = (args['extra'] ?? DEFAULT_EXTRA)
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');

  const paths = [...fromFile, ...extra]
    .map((path) => path.trim())
    .filter((path) => path !== '' && !path.startsWith('#'));

  // 同一份路径清单要在每个加速域名下各刷一遍；清单里本身就带协议的 URL 原样保留、不重复。
  const urls = Array.from(
    new Set(
      paths.flatMap((path) =>
        path.startsWith('http') ? [path] : bases.map((base) => toUrl(base, path)),
      ),
    ),
  );

  const batchSize = Number(args['batch'] ?? '100');
  console.log(`[purge-dcdn] 域名 ${bases.join(' ')}，待刷新 ${urls.length} 个 URL，每批 ${batchSize} 个`);

  if (args['dry-run'] === 'true') {
    urls.forEach((url) => console.log(`  ${url}`));
    return;
  }

  let done = 0;
  let batchNo = 0;
  for (let i = 0; i < urls.length; i += batchSize) {
    const batch = urls.slice(i, i + batchSize);
    batchNo += 1;
    const result = await submit(batch, accessKey, secretKey);
    done += batch.length;
    console.log(`[purge-dcdn] 第 ${batchNo} 批已提交（${batch.length} 个）：${JSON.stringify(result.Result ?? result)}`);
  }
  console.log(`[purge-dcdn] 刷新任务提交完成，共 ${done} 个 URL`);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error('[purge-dcdn] 刷新失败', error);
    process.exit(1);
  });
}
