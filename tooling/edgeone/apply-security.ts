/**
 * 用腾讯云 EdgeOne API 补齐 GitHub Pages 发不出来的安全响应头与压缩配置。
 *
 * 背景：站点是静态导出，托管在 GitHub Pages；Pages 不支持自定义响应头，
 * 生产流量前面的 EdgeOne 才是唯一能改响应头/压缩的位置。
 * 报告（webanalyzer.dev）里 Security 46 分、Performance 的 Brotli 一项都出在这里。
 *
 * 用法（在 CI 里跑，凭据来自仓库 Secrets）：
 *   bun run tooling/edgeone/apply-security.ts --mode read     # 只读：打印当前配置与规则
 *   bun run tooling/edgeone/apply-security.ts --mode zone     # 写入：HSTS + Brotli 压缩
 *   bun run tooling/edgeone/apply-security.ts --mode headers  # 写入：安全响应头规则
 *   bun run tooling/edgeone/apply-security.ts --mode revalidate # 写入：HTML 浏览器弱缓存
 *
 * 为什么分三步：改生产 CDN 的代价不对称，先看清现状，再动最容易出事的那一项。
 * 站点级配置（HSTS / 智能压缩）只影响这两项，规则引擎则会牵扯既有缓存规则，
 * 所以分成两个开关，出问题能单独回退。
 */

import { createHash, createHmac } from 'node:crypto';

const HOST = 'teo.tencentcloudapi.com';
const SERVICE = 'teo';
const VERSION = '2022-09-01';
const DEFAULT_ZONE_ID = 'zone-3z31tumpb505';

/** HSTS：一年。includeSubDomains 先不开——站点只有 www，开了会把整域的所有子域都锁死。 */
const HSTS = {
  Switch: 'on',
  Timeout: 31536000,
  IncludeSubDomains: 'off',
  Preload: 'off',
} as const;

/** 智能压缩：brotli 优先，gzip 兜底（旧客户端仍然要能用） */
const COMPRESSION = {
  Switch: 'on',
  Algorithms: ['brotli', 'gzip'],
} as const;

const SECURITY_HEADERS_RULE_NAME = '安全响应头（站点级）';
/**
 * GitHub Pages 不服务 `.well-known` 这类点开头的目录（实测 404），
 * 所以在仓库根也放一份 security.txt，边缘把规范路径回源重写到根路径，
 * 这样 RFC 9116 的规范位置与「真的能打开」两个要求同时满足。
 */
const SECURITY_TXT_RULE_NAME = 'security.txt 回源路径重写';

/**
 * AI 与索引类文本文件：这些文件没有 HTML 缓存规则覆盖，缓存时间只跟源站
 * GitHub Pages 给的 max-age=600 走。页面本身就是跨洋回源，一旦缓存过期又撞上
 * 网络抖动，TTFB 会到 8~11 秒——Lighthouse 的 llms.txt 审计就因为这样报
 * 「Timed out fetching resource」。这里把它们的节点缓存拉到 1 天，
 * 发布流程本来就带 purge（diff 里包含这些文件），所以不会读到旧内容。
 */
const STATIC_TEXT_CACHE_RULE_NAME = 'AI 与索引文本文件边缘缓存（1 天）';

const STATIC_TEXT_CACHE_PATHS = [
  '/llms.txt',
  '/llms-full.txt',
  '/robots.txt',
  '/sitemap.xml',
  '/indexnow-key.txt',
] as const;

/** 用 in [...] 枚举字面路径：多值必须逗号分隔（空格分隔会报语法错误）；
 * 不用 matches 写正则，是因为这条接口对反斜杠转义有额外处理，实测解析失败。 */
const STATIC_TEXT_CACHE_CONDITION =
  "${http.request.uri.path} in [" + STATIC_TEXT_CACHE_PATHS.map((path) => `'${path}'`).join(',') + "]";

/**
 * HTML 文档：源站 GitHub Pages 给的是 `cache-control: max-age=600`，
 * 浏览器因此可以拿着 10 分钟前的文档去请求「新构建才有的」哈希资源。发版后
 * 那几分钟里就会同时出现两种故障：旧哈希 404，以及「`…css was preloaded
 * but not used`」（文档里的 preload 指向上一构建的 CSS，而运行时解析到的是
 * 新构建的 CSS）。这两条都不是代码 bug，是「旧文档 + 新资源」的时间窗。
 *
 * 处理办法：边缘给 HTML 盖上 `max-age=0, must-revalidate`，浏览器每次导航都
 * 回边缘校验一次（EdgeOne 的 HTML 规则带 IgnoreCacheControl=on，节点缓存仍是
 * 30 分钟，不会真的每次回源），发版后浏览器拿到的文档必定与新构建对齐。
 *
 * 条件用字面路径枚举，不用 `matches '^/.*(\.html|/)$'`：这条接口对条件里的
 * 反斜杠转义有额外处理，实测直接报
 * `ConfigConditionValueEmptyError ... offset: 50`（值为空）。站点只有这 5 个
 * HTML 文档入口（`src/app` 下的 `page.tsx` / `route.ts` / `*.html`），枚举足够，
 * 也不会误伤 `/_next/static/*`。
 */
const HTML_REVALIDATE_RULE_NAME = 'HTML 文档浏览器每次校验';

const HTML_REVALIDATE_PATHS = [
  '/',
  '/index.html',
  '/404.html',
  '/browser-unsupported.html',
  '/offline-fallback.html',
] as const;

const HTML_REVALIDATE_CONDITION =
  "${http.request.uri.path} in [" + HTML_REVALIDATE_PATHS.map((path) => `'${path}'`).join(',') + "]";


/**
 * 站点不嵌入任何第三方页面、不调用摄像头/麦克风/定位，权限策略统一收到最紧。
 * X-Frame-Options 与 CSP 的 frame-ancestors 在静态托管下都只能靠边缘补，
 * 后者在 meta 形态会被浏览器忽略，所以这里两条都下发。
 */
const SECURITY_HEADERS = [
  { Action: 'set', Name: 'X-Content-Type-Options', Value: 'nosniff' },
  { Action: 'set', Name: 'X-Frame-Options', Value: 'DENY' },
  { Action: 'set', Name: 'Referrer-Policy', Value: 'strict-origin-when-cross-origin' },
  {
    Action: 'set',
    Name: 'Permissions-Policy',
    Value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
  { Action: 'set', Name: 'Cross-Origin-Opener-Policy', Value: 'same-origin' },
  { Action: 'set', Name: 'Cross-Origin-Resource-Policy', Value: 'same-origin' },
] as const;

const sha256Hex = (input: string): string => createHash('sha256').update(input).digest('hex');
const hmac = (key: string | Buffer, message: string): Buffer =>
  createHmac('sha256', key).update(message).digest();

function deriveSigningKey(secretKey: string, date: string): Buffer {
  const kDate = hmac(`TC3${secretKey}`, date);
  const kService = hmac(kDate, SERVICE);
  return hmac(kService, 'tc3_request');
}

interface CallOptions {
  secretId: string;
  secretKey: string;
  action: string;
  payload: Record<string, unknown>;
}

/** 腾讯云 TC3-HMAC-SHA256 签名，只支持 POST + application/json。 */
async function callTencent({ secretId, secretKey, action, payload }: CallOptions) {
  const timestamp = Math.floor(Date.now() / 1000);
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const body = JSON.stringify(payload);
  const canonicalHeaders = [
    'content-type:application/json; charset=utf-8',
    `host:${HOST}`,
    `x-tc-action:${action.toLowerCase()}`,
  ].join('\n');
  const signedHeaders = 'content-type;host;x-tc-action';
  const credentialScope = `${date}/${SERVICE}/tc3_request`;
  const stringToSign = [
    'TC3-HMAC-SHA256',
    String(timestamp),
    credentialScope,
    sha256Hex(
      ['POST', '/', '', `${canonicalHeaders}\n`, signedHeaders, sha256Hex(body)].join('\n'),
    ),
  ].join('\n');
  const signature = hmac(deriveSigningKey(secretKey, date), stringToSign).toString('hex');

  const response = await fetch(`https://${HOST}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json; charset=utf-8',
      authorization: `TC3-HMAC-SHA256 Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      'x-tc-action': action,
      'x-tc-version': VERSION,
      'x-tc-timestamp': String(timestamp),
    },
    body,
  });

  const json = (await response.json()) as { Response?: Record<string, unknown> };
  const error = (json.Response?.Error ?? {}) as { Code?: string; Message?: string };
  if (error.Code) {
    throw new Error(`${action} 失败 ${error.Code}: ${error.Message}`);
  }
  return json.Response ?? {};
}

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      out[arg.slice(2)] = 'true';
    } else {
      out[arg.slice(2)] = next;
      i += 1;
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const mode = args.mode ?? 'read';
const zoneId = args['zone-id'] ?? process.env.EDGEONE_ZONE_ID ?? DEFAULT_ZONE_ID;
const secretId = process.env.TENCENT_SECRET_ID ?? '';
const secretKey = process.env.TENCENT_SECRET_KEY ?? '';

async function main() {
  if (!secretId || !secretKey) {
    console.log('[edgeone-security] 未配置 TENCENT_SECRET_ID / TENCENT_SECRET_KEY，跳过');
    return;
  }

  const creds = { secretId, secretKey };

  const setting = (await callTencent({
    ...creds,
    action: 'DescribeL7AccSetting',
    payload: { ZoneId: zoneId },
  })) as { ZoneConfig?: { HSTS?: unknown; Compression?: unknown } };
  console.log('[当前站点级配置] HSTS =', JSON.stringify(setting.ZoneConfig?.HSTS));
  console.log('[当前站点级配置] Compression =', JSON.stringify(setting.ZoneConfig?.Compression));

  if (mode === 'zone' || mode === 'all') {
    await callTencent({
      ...creds,
      action: 'ModifyL7AccSetting',
      payload: { ZoneId: zoneId, ZoneConfig: { HSTS, Compression: COMPRESSION } },
    });
    console.log('[写入] HSTS 与智能压缩（brotli + gzip）已提交');
  }

  const rules = (await callTencent({
    ...creds,
    action: 'DescribeL7AccRules',
    payload: { ZoneId: zoneId, Offset: 0, Limit: 100 },
  })) as { Rules?: { RuleName?: string; Status?: string; Branches?: { Condition?: string }[] }[] };
  const list = rules.Rules ?? [];
  console.log(`[当前规则] 共 ${list.length} 条：`);
  for (const rule of list) {
    console.log(`  - ${rule.RuleName ?? '(未命名)'} [${rule.Status ?? '-'}]`);
    for (const branch of rule.Branches ?? []) {
      if (branch.Condition) console.log(`      if ${branch.Condition}`);
    }
  }

  if (mode === 'dump') {
    console.log(JSON.stringify(list, null, 2));
    return;
  }

  if (mode === 'securitytxt' || mode === 'all') {
    if (list.some((rule) => rule.RuleName === SECURITY_TXT_RULE_NAME)) {
      console.log(`[跳过] 规则「${SECURITY_TXT_RULE_NAME}」已存在`);
    } else {
      await callTencent({
        ...creds,
        action: 'CreateL7AccRules',
        payload: {
          ZoneId: zoneId,
          Rules: [
            {
              RuleName: SECURITY_TXT_RULE_NAME,
              Status: 'enable',
              Description: ['GitHub Pages 不服务 .well-known 目录，回源改写到 /security.txt'],
              Branches: [
                {
                  Condition: "${http.request.uri.path} in ['/.well-known/security.txt']",
                  Actions: [
                    {
                      Name: 'UpstreamURLRewrite',
                      UpstreamURLRewriteParameters: { Type: 'Path', Action: 'replace', Value: '/security.txt' },
                    },
                  ],
                },
              ],
            },
          ],
        },
      });
      console.log('[写入] security.txt 回源重写规则已创建');
    }
  }

  if (mode === 'cache' || mode === 'all') {
    if (list.some((rule) => rule.RuleName === STATIC_TEXT_CACHE_RULE_NAME)) {
      console.log(`[跳过] 规则「${STATIC_TEXT_CACHE_RULE_NAME}」已存在`);
    } else {
      console.log('[condition]', STATIC_TEXT_CACHE_CONDITION);
      await callTencent({
        ...creds,
        action: 'CreateL7AccRules',
        payload: {
          ZoneId: zoneId,
          Rules: [
            {
              RuleName: STATIC_TEXT_CACHE_RULE_NAME,
              Status: 'enable',
              Description: [
                'AI 抓取与索引文件走 1 天节点缓存，避开跨洋回源抖动（llms.txt 审计超时）',
                `覆盖：${STATIC_TEXT_CACHE_PATHS.join(' ')}`,
              ],
              Branches: [
                {
                  Condition: STATIC_TEXT_CACHE_CONDITION,
                  Actions: [
                    {
                      Name: 'Cache',
                      CacheParameters: {
                        CustomTime: { Switch: 'on', IgnoreCacheControl: 'on', CacheTime: 86400 },
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      });
      console.log('[写入] AI 与索引文本文件边缘缓存规则已创建');
    }
  }

  if (mode === 'revalidate' || mode === 'all') {
    if (list.some((rule) => rule.RuleName === HTML_REVALIDATE_RULE_NAME)) {
      console.log(`[跳过] 规则「${HTML_REVALIDATE_RULE_NAME}」已存在`);
    } else {
      console.log('[condition]', HTML_REVALIDATE_CONDITION);
      await callTencent({
        ...creds,
        action: 'CreateL7AccRules',
        payload: {
          ZoneId: zoneId,
          Rules: [
            {
              RuleName: HTML_REVALIDATE_RULE_NAME,
              Status: 'enable',
              Description: [
                'HTML 不再让浏览器缓存 10 分钟，每次导航回边缘校验，避免「旧文档 + 新构建资源」窗口',
                'EdgeOne 的 HTML 30 分钟节点缓存（IgnoreCacheControl=on）不受影响',
              ],
              Branches: [
                {
                  Condition: HTML_REVALIDATE_CONDITION,
                  Actions: [
                    {
                      Name: 'ModifyResponseHeader',
                      ModifyResponseHeaderParameters: {
                        HeaderActions: [
                          { Action: 'set', Name: 'Cache-Control', Value: 'max-age=0, must-revalidate' },
                        ],
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      });
      console.log('[写入] HTML 浏览器弱缓存规则已创建');
    }
  }

  if (mode === 'headers' || mode === 'all') {
    if (list.some((rule) => rule.RuleName === SECURITY_HEADERS_RULE_NAME)) {
      console.log(`[跳过] 规则「${SECURITY_HEADERS_RULE_NAME}」已存在，避免重复下发`);
      return;
    }
    /**
     * 条件表达式用 `matches '.*'` 匹配全部请求：这是本 zone 既有三条规则里已经在用的写法，
     * 直接照搬最稳（`in ['a' 'b']` 的多值形式在这个接口会报 ConfigConditionSyntaxError）。
     * 想收紧到具体域名时，先跑一次 --mode read 看现有规则的表达式再改。
     */
    const condition = "${http.request.host} matches '.*'";
    await callTencent({
      ...creds,
      action: 'CreateL7AccRules',
      payload: {
        ZoneId: zoneId,
        Rules: [
          {
            RuleName: SECURITY_HEADERS_RULE_NAME,
            Status: 'enable',
            Description: ['补 GitHub Pages 无法下发的安全响应头（webanalyzer.dev 报告 Security 项）'],
            Branches: [
              {
                Condition: condition,
                Actions: [
                  {
                    Name: 'ModifyResponseHeader',
                    ModifyResponseHeaderParameters: { HeaderActions: SECURITY_HEADERS },
                  },
                ],
              },
            ],
          },
        ],
      },
    });
    console.log('[写入] 安全响应头规则已创建');
  }
}

void main().catch((error: unknown) => {
  console.error('[edgeone-security] 失败：', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
