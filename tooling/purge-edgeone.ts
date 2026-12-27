#!/usr/bin/env bun
/**
 * 部署后清理腾讯云 EdgeOne 节点缓存。
 *
 * 背景：站点是 GitHub Pages 静态导出，EdgeOne 负责边缘 HTTPS、缓存与回源。
 * `_next/static/**` 带内容哈希，可以长缓存；HTML 文件名不变、内容每次发版都变，
 * 音乐快照 JSON/LRC 等非哈希文件也可能在发布间更新，因此部署成功后按生成的
 * 路径清单（当前 HTML 与相对上一版发生变化的 music 文件）提交 purge_url 刷新任务。
 *
 * 接口：EdgeOne CreatePurgeTask（Version 2022-09-01，POST teo.tencentcloudapi.com）。
 * 腾讯云 TC3-HMAC-SHA256 签名自行实现，只依赖 node:crypto。
 *
 * 用法：
 *   TENCENT_SECRET_ID=… TENCENT_SECRET_KEY=… bun run tooling/purge-edgeone.ts \
 *     --base https://www.zhang-wentao.tech,https://zhang-wentao.tech \
 *     --paths-file purge-paths.txt
 *
 * 参数：
 *   --base        站点根地址（必填，可逗号分隔多个，结尾斜杠会被去掉）。
 *   --paths-file  相对路径清单，一行一个（通常由 out/ 下的 *.html 生成）。
 *   --extra       额外固定路径，逗号分隔；默认 sw.js,service-worker/sw.js,manifest.webmanifest。
 *   --zone-id     EdgeOne 站点 ID；也可用 EDGEONE_ZONE_ID。
 *   --batch       单次请求 URL 上限，默认 100。
 *   --dry-run     只打印将要提交的 URL，不发请求。
 */

import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

const HOST = 'teo.tencentcloudapi.com';
const SERVICE = 'teo';
const VERSION = '2022-09-01';
const ACTION = 'CreatePurgeTask';
const REGION = 'ap-guangzhou';
const DEFAULT_ZONE_ID = 'zone-3z31tumpb505';
const DEFAULT_EXTRA = 'sw.js,service-worker/sw.js,manifest.webmanifest';

const sha256Hex = (input: string): string => createHash('sha256').update(input).digest('hex');
const hmac = (key: string | Buffer, message: string): Buffer =>
  createHmac('sha256', key).update(message).digest();

function canonicalTimestamp(now: Date = new Date()): number {
  return Math.floor(now.getTime() / 1000);
}

function dateStamp(timestamp: number): string {
  return new Date(timestamp * 1000).toISOString().slice(0, 10);
}

/** TC3 派生密钥：TC3+SecretKey → 日期 → 服务 → tc3_request。 */
function deriveSigningKey(secretKey: string, date: string): Buffer {
  const kDate = hmac(`TC3${secretKey}`, date);
  const kService = hmac(kDate, SERVICE);
  return hmac(kService, 'tc3_request');
}

interface SignOptions {
  secretId: string;
  secretKey: string;
  timestamp: number;
  body: string;
}

function signRequest({ secretId, secretKey, timestamp, body }: SignOptions): string {
  const date = dateStamp(timestamp);
  const canonicalHeaders = [
    'content-type:application/json; charset=utf-8',
    `host:${HOST}`,
    `x-tc-action:${ACTION.toLowerCase()}`,
  ].join('\n');
  const signedHeaders = 'content-type;host;x-tc-action';
  const canonicalRequest = [
    'POST',
    '/',
    '',
    `${canonicalHeaders}\n`,
    signedHeaders,
    sha256Hex(body),
  ].join('\n');

  const credentialScope = `${date}/${SERVICE}/tc3_request`;
  const stringToSign = [
    'TC3-HMAC-SHA256',
    String(timestamp),
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');
  const signature = hmac(deriveSigningKey(secretKey, date), stringToSign).toString('hex');

  return `TC3-HMAC-SHA256 Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}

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

interface TencentError {
  Code?: string;
  Message?: string;
}

interface PurgeResponse {
  Response?: {
    JobId?: string;
    FailedList?: unknown[];
    Error?: TencentError;
    RequestId?: string;
  };
}

async function submitPurge(
  urls: string[],
  options: {
    secretId: string;
    secretKey: string;
    zoneId: string;
  },
): Promise<PurgeResponse> {
  const body = JSON.stringify({
    ZoneId: options.zoneId,
    Type: 'purge_url',
    Targets: urls,
    EncodeUrl: true,
  });
  const timestamp = canonicalTimestamp();
  const authorization = signRequest({
    secretId: options.secretId,
    secretKey: options.secretKey,
    timestamp,
    body,
  });

  const res = await fetch(`https://${HOST}/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Host: HOST,
      'X-TC-Action': ACTION,
      'X-TC-Version': VERSION,
      'X-TC-Timestamp': String(timestamp),
      'X-TC-Region': REGION,
      Authorization: authorization,
    },
    body,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${text}`);

  let parsed: PurgeResponse;
  try {
    parsed = JSON.parse(text) as PurgeResponse;
  } catch {
    throw new Error(`响应不是 JSON：${text.slice(0, 200)}`);
  }

  const error = parsed.Response?.Error;
  if (error) {
    throw new Error(`EdgeOne 接口报错 ${error.Code ?? ''}: ${error.Message ?? ''}`);
  }
  return parsed;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const secretId =
    process.env.TENCENT_SECRET_ID ?? process.env.TENCENTCLOUD_SECRETID ?? '';
  const secretKey =
    process.env.TENCENT_SECRET_KEY ?? process.env.TENCENTCLOUD_SECRETKEY ?? '';
  const zoneId = args['zone-id'] ?? process.env.EDGEONE_ZONE_ID ?? DEFAULT_ZONE_ID;

  if (secretId === '' || secretKey === '') {
    console.log('[purge-edgeone] 未配置 TENCENT_SECRET_ID / TENCENT_SECRET_KEY，跳过 EdgeOne 刷新');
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

  // 同一份路径清单在每个域名下各刷一遍；完整 URL 原样保留。
  const urls = Array.from(
    new Set(
      paths.flatMap((path) =>
        path.startsWith('http') ? [path] : bases.map((base) => toUrl(base, path)),
      ),
    ),
  );

  if (urls.length === 0) {
    console.log('[purge-edgeone] 没有待刷新 URL，跳过');
    return;
  }

  const batchSize = Number(args['batch'] ?? '100');
  console.log(`[purge-edgeone] zone=${zoneId}，域名 ${bases.join(' ')}，待刷新 ${urls.length} 个 URL，每批 ${batchSize} 个`);

  if (args['dry-run'] === 'true') {
    urls.forEach((url) => console.log(`  ${url}`));
    return;
  }

  let done = 0;
  let batchNo = 0;
  for (let i = 0; i < urls.length; i += batchSize) {
    const batch = urls.slice(i, i + batchSize);
    batchNo += 1;
    const result = await submitPurge(batch, { secretId, secretKey, zoneId });
    done += batch.length;
    const failed = result.Response?.FailedList ?? [];
    console.log(
      `[purge-edgeone] 第 ${batchNo} 批已提交（${batch.length} 个）：JobId=${result.Response?.JobId ?? '-'}，失败 ${failed.length} 个`,
    );
    if (failed.length > 0) {
      throw new Error(`EdgeOne 刷新存在失败项：${JSON.stringify(failed)}`);
    }
  }
  console.log(`[purge-edgeone] 刷新任务提交完成，共 ${done} 个 URL`);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error('[purge-edgeone] 刷新失败', error);
    process.exit(1);
  });
}
