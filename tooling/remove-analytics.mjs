/**
 * 一次性脚本：把站点统计（自建 Umami 克隆 + Umami 客户端 + Vercel Analytics / Speed Insights）
 * 从代码库里整体摘掉。由临时工作流调用，跑完自己删除自己。
 *
 * 设计原则：所有改动都是「精确字符串替换」或「按唯一命中行删除」，
 * 找不到目标片段就抛错退出，避免在文件漂移时静默改错位置。
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = process.argv[2] ?? process.cwd();
const at = (rel) => join(root, rel);

const DELETED = [
  // 统计看板（数据层 + UI）
  'src/features/analytics/AnalyticsTracker.tsx',
  'src/features/analytics/AuthBar.tsx',
  'src/features/analytics/Dashboard.tsx',
  'src/features/analytics/DeploymentBadge.tsx',
  'src/features/analytics/GoalPanel.tsx',
  'src/features/analytics/InsightPanels.tsx',
  'src/features/analytics/ServerDashboard.tsx',
  'src/features/analytics/SharePanel.tsx',
  'src/features/analytics/ShareReport.tsx',
  'src/features/analytics/index.ts',
  'src/features/analytics/ui.tsx',
  'src/features/analytics/lib/analyticsApi.ts',
  'src/features/analytics/lib/auth.ts',
  'src/features/analytics/lib/collector.ts',
  'src/features/analytics/lib/deployment.ts',
  'src/features/analytics/lib/exportCsv.ts',
  'src/features/analytics/lib/storage.ts',
  'src/features/analytics/lib/types.ts',
  'src/features/analytics/lib/useAnalytics.ts',
  'src/features/analytics/lib/useAnalyticsDeployment.ts',
  'src/features/analytics/lib/useAnalyticsSession.ts',
  'src/features/analytics/lib/useServerAnalytics.ts',
  // 看板页面与健康检查路由
  'src/app/analytics/page.tsx',
  'src/app/analytics/share/page.tsx',
  'src/app/api/analytics/health/route.ts',
  // 统计配置与客户端
  'src/config/site/analytics.ts',
  'src/lib/umami.ts',
  'src/features/donate/analytics.ts',
  // 内置的 Vercel 统计客户端
  'src/vendor/vercel-analytics/LICENSE',
  'src/vendor/vercel-analytics/manifest.json',
  'src/vendor/vercel-analytics/package.json',
  'src/vendor/vercel-analytics/dist/next/index.d.ts',
  'src/vendor/vercel-analytics/dist/next/index.mjs',
  'src/vendor/vercel-analytics/next/index.d.mts',
  'src/vendor/vercel-analytics/next/index.d.ts',
  'src/vendor/vercel-analytics/next/index.mjs',
  'src/vendor/vercel-speed-insights/LICENSE',
  'src/vendor/vercel-speed-insights/manifest.json',
  'src/vendor/vercel-speed-insights/package.json',
  'src/vendor/vercel-speed-insights/dist/next/index.d.ts',
  'src/vendor/vercel-speed-insights/dist/next/index.mjs',
  'src/vendor/vercel-speed-insights/next/index.d.mts',
  'src/vendor/vercel-speed-insights/next/index.d.ts',
  'src/vendor/vercel-speed-insights/next/index.mjs',
  // 只服务于第三方统计脚本的首帧噪音过滤
  'src/scripts/perf-observer-guard.js',
  // 同步/校验脚本
  'tooling/vendor/check-vercel-analytics.ts',
  'tooling/vendor/sync-vercel-analytics.ts',
  'tooling/vendor/check-vercel-speed-insights.ts',
  'tooling/vendor/sync-vercel-speed-insights.ts',
  // 数据层
  'supabase/functions/analytics/index.ts',
  'supabase/functions/analytics/insights.ts',
  'supabase/functions/analytics/goals.ts',
  'supabase/functions/analytics/README.md',
  'supabase/migrations/20261225000000_analytics.sql',
  'supabase/migrations/20261226000000_parity.sql',
  'supabase/migrations/20261227000000_insights.sql',
  'supabase/migrations/20261228000000_goal.sql',
];

/** 精确替换；目标片段不存在就直接失败 */
function patch(rel, from, to = '') {
  const file = at(rel);
  const src = readFileSync(file, 'utf8');
  if (!src.includes(from)) {
    throw new Error(`未找到待替换片段：${rel}\n---\n${from}\n---`);
  }
  writeFileSync(file, src.replace(from, to));
}

/** 删除包含指定片段的整行；要求全文件只命中一行 */
function dropLine(rel, needle) {
  const file = at(rel);
  const lines = readFileSync(file, 'utf8').split('\n');
  const hits = lines.reduce((acc, line, index) => (line.includes(needle) ? [...acc, index] : acc), []);
  if (hits.length !== 1) {
    throw new Error(`${rel} 中「${needle}」命中 ${hits.length} 行，期望 1 行`);
  }
  lines.splice(hits[0], 1);
  writeFileSync(file, lines.join('\n'));
}

function overwrite(rel, content) {
  const file = at(rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

for (const rel of DELETED) rmSync(at(rel), { force: true });

// ── 配置入口 ──────────────────────────────────────────────────────────
patch('src/config/site/index.ts', "export * from './analytics';\n");

// ── PWA / CSP 白名单 ──────────────────────────────────────────────────
patch(
  'src/config/site/pwa.ts',
  `import {
  SITE_ANALYTICS_ENABLED,
  SITE_ANALYTICS_SERVER,
  SITE_ANALYTICS_SERVER_HOSTNAME,
  SITE_ANALYTICS_URL,
} from './analytics';

/**
 * 统计服务主机名（从 SITE_ANALYTICS_URL 解析；未启用 Umami 时为空，SW 不做特殊放行）。
 * SW 由 esbuild 单独编译、不能用路径别名，src/app/sw.ts 通过相对路径引用本文件消费此清单。
 */
const ANALYTICS_HOSTNAME = SITE_ANALYTICS_ENABLED ? new URL(SITE_ANALYTICS_URL).hostname : '';

`,
);
patch(
  'src/config/site/pwa.ts',
  `  /**
   * 统计服务主机名清单：src/app/sw.ts 据此把这些域名的跨域请求设为
   * NetworkOnly。defaultCache 末尾的「所有跨域请求」规则用 NetworkFirst，
   * 统计脚本（script.js / recorder.js / /api/event 上报）网络抖动时 SW 会
   * 抛 no-response 未捕获错误且缓存第三方脚本无离线价值；直连网络后失败
   * 由浏览器自行处理，控制台不再有 SW 报错。
   */
  analyticsHostnames: [
    ...(SITE_ANALYTICS_ENABLED ? [ANALYTICS_HOSTNAME] : []),
    // 自建统计服务（Supabase Edge Function）：上报与查询同样不该被 SW 缓存
    ...(SITE_ANALYTICS_SERVER ? [SITE_ANALYTICS_SERVER_HOSTNAME] : []),
  ],

`,
);
patch(
  'src/config/site/pwa.ts',
  `    script: [
      ...(SITE_ANALYTICS_ENABLED ? [SITE_ANALYTICS_URL] : []),
      'https://va.vercel-scripts.com',
    ],`,
  `    script: [],`,
);
patch(
  'src/config/site/pwa.ts',
  `    connectShared: [
      ...(SITE_ANALYTICS_ENABLED ? [SITE_ANALYTICS_URL, 'wss://cloud.umami.is'] : []),
      // 自建统计服务：上报（/collect）与看板查询（/stats 等）都要放行
      ...(SITE_ANALYTICS_SERVER ? [SITE_ANALYTICS_SERVER] : []),
      'https://va.vercel-scripts.com',
    ],`,
  `    connectShared: [],`,
);

// ── Service Worker 的统计域名直连规则 ────────────────────────────────
patch(
  'src/app/sw.ts',
  `  // 统计脚本与上报接口（script.js / recorder.js / /api/event 等）直连网络：
  // defaultCache 末尾的「所有跨域请求」规则用 NetworkFirst，统计服务网络抖动时
  // SW 会抛 no-response 未捕获错误（FetchEvent ... network error response），
  // 且缓存第三方脚本无离线价值。直连后失败由浏览器自行处理，不再有 SW 报错。
  {
    matcher: (options) =>
      !isMediaRequest(options) &&
      !options.sameOrigin &&
      SITE_PWA.analyticsHostnames.includes(options.url.hostname),
    handler: new NetworkOnly(),
  },
`,
);

// ── 根布局 ────────────────────────────────────────────────────────────
patch(
  'src/app/layout.tsx',
  `import { Analytics } from '@/vendor/vercel-analytics/next/index.mjs';
import { SpeedInsights } from '@/vendor/vercel-speed-insights/next/index.mjs';
`,
);
dropLine('src/app/layout.tsx', "@/features/analytics/AnalyticsTracker");
patch(
  'src/app/layout.tsx',
  `import { SITE_ANALYTICS_ENABLED, SITE_ANALYTICS_URL, SITE_LANG } from '@/config/site';`,
  `import { SITE_LANG } from '@/config/site';`,
);
patch(
  'src/app/layout.tsx',
  `        {SITE_ANALYTICS_ENABLED && (
          <link rel="preconnect" href={SITE_ANALYTICS_URL} />
        )}
`,
);
dropLine('src/app/layout.tsx', '<AnalyticsTracker />');
patch(
  'src/app/layout.tsx',
  `          {/* Vercel 统计只在 Vercel 构建注入（本地 next dev 不上报）。境内流量经 DCDN 回源，
              同源 /_vercel/* 上报同样透传到 Vercel。预览部署记为 development，避免预览流量计入生产数据。 */}
          {process.env.VERCEL === '1' ? (
            <>
              <Analytics
                mode={process.env.VERCEL_ENV === 'production' ? 'production' : 'development'}
              />
              <SpeedInsights />
            </>
          ) : null}
`,
);

// ── 首页 ──────────────────────────────────────────────────────────────
patch(
  'src/features/home/home.tsx',
  `import useEventEmitter from '@/hooks/use-event-emitter';import {
  SITE_ANALYTICS_DOMAINS,
  SITE_ANALYTICS_ENABLED,
  SITE_ANALYTICS_URL,
  SITE_ANALYTICS_WEBSITE_ID,
} from '@/config/site';
import { identifyUmami, initUmami, trackEvent } from '@/lib/umami';
import { markSiteContentReady } from '@/lib/app-events';`,
  `import useEventEmitter from '@/hooks/use-event-emitter';
import { markSiteContentReady } from '@/lib/app-events';`,
);
patch(
  'src/features/home/home.tsx',
  `import React, { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';`,
  `import React, { lazy, Suspense, useState, useSyncExternalStore } from 'react';`,
);
patch(
  'src/features/home/home.tsx',
  `      case AvatarEvent.LOADING: {
        trackEvent('avatar', { status: 'loading' });
        break;
      }
      case AvatarEvent.FAILED: {
        trackEvent('avatar', { status: 'failed' });
        markSiteContentReady();
        break;
      }
      case AvatarEvent.SHOW: {
        trackEvent('avatar', { status: 'shown' });
        break;
      }
`,
  `      case AvatarEvent.FAILED: {
        markSiteContentReady();
        break;
      }
`,
);
patch(
  'src/features/home/home.tsx',
  `  useEffect(() => {
    if (!SITE_ANALYTICS_ENABLED) return;

    initUmami({
      url: SITE_ANALYTICS_URL,
      websiteId: SITE_ANALYTICS_WEBSITE_ID,
      domains: SITE_ANALYTICS_DOMAINS,
      environment: process.env.NODE_ENV,
      doNotTrack: true,
      // UTM 参数存放在查询串里，开启 excludeSearch 会把 utm_* 一并丢弃，UTM 洞察将无数据
      excludeSearch: false,
      excludeHash: true,
      // 使用内置 Web Vitals 采集，替代自定义的 web-vitals 事件
      performance: true,
      // 采集未捕获异常与未处理的 Promise 拒绝，后台「监控 → 错误」查看
      errors: true,
      // 默认关闭会话录制，避免隐私与带宽开销
      replays: true,
    });

    const displayMode =
      ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay', 'browser'].find(
        (mode) => window.matchMedia(\`(display-mode: \${mode})\`).matches,
      ) ?? 'browser';

    identifyUmami({
      locale: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      // WCO 也是安装态，不能只匹配 standalone，否则默认 WCO 会被统计成浏览器访问
      standalone: displayMode === 'browser' ? 'no' : 'yes',
      displayMode,
      screen: \`\${window.screen.width}x\${window.screen.height}\`,
    });
  }, []);

`,
);
patch(
  'src/features/home/home.tsx',
  `                onContactClick={() => {
                  trackEvent('contact-open', { source: 'profile' });
                  setContactOpen(true);
                }}
                onDonateClick={() => {
                  trackEvent('donate-open', { source: 'profile' });
                  setDonateOpen(true);
                }}`,
  `                onContactClick={() => {
                  setContactOpen(true);
                }}
                onDonateClick={() => {
                  setDonateOpen(true);
                }}`,
);

// ── 社交链接上的 Umami 自动事件属性 ───────────────────────────────────
patch(
  'src/features/profile/links.tsx',
  `            rel="noreferrer"
            data-umami-event="social-link"
            data-umami-event-platform={id}
`,
  `            rel="noreferrer"
`,
);

// ── 业务调用点：首页以外的事件上报全部摘掉 ────────────────────────────
dropLine('src/features/donate/pay-page.tsx', "import { captureException, trackEvent } from '@/lib/umami';");
dropLine('src/features/donate/pay-page.tsx', "import { trackDonationRevenue } from './analytics';");
patch(
  'src/features/donate/pay-page.tsx',
  `          if (next.channel) {
            trackDonationRevenue({
              orderId: next.orderId,
              amount: next.amount,
              channel: next.channel,
            });
          }
          trackEvent('donate-result', { status: 'paid' });
`,
);
dropLine('src/features/donate/pay-page.tsx', "trackEvent('donate-result', { status: 'closed' });");
dropLine('src/features/donate/pay-page.tsx', "trackEvent('donate-result', { status: 'failed' });");
dropLine('src/features/donate/pay-page.tsx', "trackEvent('donate-create', { channel: pick, mode: 'resume' });");
patch(
  'src/features/donate/pay-page.tsx',
  `      trackEvent('donate-create', {
        channel: pick,
        mode: result.payment ? 'jsapi' : result.codeUrl ? 'native' : 'redirect',
      });
`,
);
dropLine('src/features/donate/pay-page.tsx', "captureException(error, { feature: 'donate-pay-jsapi' });");
patch(
  'src/features/donate/pay-page.tsx',
  `    } catch (error) {
      setMessage('微信支付未能拉起，请点击下方按钮重试');
    }`,
  `    } catch {
      setMessage('微信支付未能拉起，请点击下方按钮重试');
    }`,
);
dropLine('src/features/donate/pay-page.tsx', "captureException(error, { feature: 'donate-pay-create' });");

dropLine('src/features/donate/donate-dialog.tsx', "import { captureException, trackEvent } from '@/lib/umami';");
dropLine('src/features/donate/donate-dialog.tsx', "trackEvent('donate-scan', { status: 'timeout' });");
dropLine('src/features/donate/donate-dialog.tsx', "trackEvent('donate-scan', { status: 'paid' });");
dropLine('src/features/donate/donate-dialog.tsx', "trackEvent('donate-scan', { status: 'closed' });");
dropLine('src/features/donate/donate-dialog.tsx', "trackEvent('donate-scan', { status: 'failed' });");
dropLine('src/features/donate/donate-dialog.tsx', "trackEvent('donate-intent', { mode: 'single-code' });");
dropLine('src/features/donate/donate-dialog.tsx', "captureException(error, { feature: 'donate-intent' });");
dropLine('src/features/donate/donate-dialog.tsx', "trackEvent('donate-env', { env: next });");
dropLine('src/features/donate/donate-dialog.tsx', "trackEvent('donate-pay', { env });");

dropLine('src/features/contact/contact-dialog.tsx', "import { trackEvent, captureException } from '@/lib/umami';");
dropLine('src/features/contact/contact-dialog.tsx', "trackEvent('contact-submit', { status: 'success' });");
dropLine('src/features/contact/contact-dialog.tsx', "captureException(error, { feature: 'contact-form' });");
dropLine('src/features/contact/contact-dialog.tsx', "trackEvent('contact-submit', { status: 'error' });");

// ── 首帧脚本里只针对统计脚本的噪音过滤 ────────────────────────────────
dropLine('src/components/head-scripts.tsx', "import perfObserverGuardUrl from '@/scripts/perf-observer-guard.js?url';");
patch(
  'src/components/head-scripts.tsx',
  `      {/* 性能条目兼容层：过滤 Firefox 不支持的 layout-shift 等条目类型，
          消除第三方统计脚本（Umami Web Vitals）的控制台噪音。
          不改变支持的浏览器里的采集结果，也不影响布局。
          用 defer 即可：统计脚本都在 hydration 之后才注入，晚于本脚本执行。 */}
      <script src={perfObserverGuardUrl} defer />
`,
);

// ── 构建配置里指向已删目录的忽略项 ────────────────────────────────────
patch(
  'eslint.config.mjs',
  `      // Supabase Edge Function 跑在 Deno 上（Deno.serve / npm: 说明符），
      // 不属于站点的 Next/TypeScript 口径；tsconfig 已同步 exclude，
      // 类型与格式由 supabase CLI 自己校验，别让站点 lint 越界报错。
      'supabase/functions/**',
`,
);
patch(
  'tsconfig.json',
  `  "exclude": [
    "node_modules",
    "supabase/functions"
  ]`,
  `  "exclude": [
    "node_modules"
  ]`,
);

// ── 文档 ──────────────────────────────────────────────────────────────
dropLine('README.md', '- **统计**：Umami 自建统计');
dropLine('README.md', '| `VERCEL` / `VERCEL_ENV` | Vercel 内置 |');
patch(
  'README.md',
  `| \`NODE_ENV\` | 框架 / 平台内置 | 区分开发与生产行为（如 Umami 仅在生产加载） |`,
  `| \`NODE_ENV\` | 框架 / 平台内置 | 区分开发与生产行为 |`,
);
dropLine('README.md', '| `analytics.ts` | `SITE_ANALYTICS_ENABLED`');
patch('README.md', `、\`analyticsHostnames\`、CSP 跨域白名单`, `、CSP 跨域白名单`);
patch(
  'README.md',
  `### 统计

- **Umami**：\`src/config/site/analytics.ts\` 的 \`SITE_ANALYTICS_ENABLED = false\` 当前关闭——不加载 \`script.js\` / \`recorder.js\`、不输出 preconnect、CSP 与 SW 白名单也不放行 Umami 域名；\`src/lib/umami.ts\` 的 \`initUmami\` / \`identifyUmami\` / \`trackEvent\` / \`captureException\` 在禁用时直接返回。重新启用只需把开关改回 \`true\`。
- **Vercel Analytics / Speed Insights**：仅当 \`process.env.VERCEL === '1'\` 时注入（\`src/app/layout.tsx\`）。

`,
);
patch('README.md', `identity / seo / assets / analytics / donation`, `identity / seo / assets / donation`);
patch('README.md', `（http、logger、csp、umami、browser-support、utils 等）`, `（http、logger、csp、browser-support、utils 等）`);
dropLine('README.md', '- **Umami 没有数据**');
dropLine('src/vendor/PROVENANCE.md', '| `src/vendor/vercel-analytics/` | @vercel/analytics |');
dropLine('src/vendor/PROVENANCE.md', '| `src/vendor/vercel-speed-insights/` | @vercel/speed-insights |');
dropLine('src/vendor/PROVENANCE.md', '| Vercel Analytics | `tooling/vendor/sync-vercel-analytics.ts`');
dropLine('src/vendor/PROVENANCE.md', '| Vercel Speed Insights | `tooling/vendor/sync-vercel-speed-insights.ts`');
patch(
  '.env.local.example',
  `# 域名、文案、备案、打赏档位、统计与 CDN 缓存等公开配置，`,
  `# 域名、文案、备案、打赏档位与 CDN 缓存等公开配置，`,
);

// ── 收尾：残留自检 ────────────────────────────────────────────────────
const leftovers = [];
const scan = [
  'src/app/layout.tsx',
  'src/app/sw.ts',
  'src/config/site/pwa.ts',
  'src/config/site/index.ts',
  'src/features/home/home.tsx',
  'src/features/profile/links.tsx',
  'src/features/donate/pay-page.tsx',
  'src/features/donate/donate-dialog.tsx',
  'src/features/contact/contact-dialog.tsx',
  'src/components/head-scripts.tsx',
  'eslint.config.mjs',
  'tsconfig.json',
  'README.md',
  'src/vendor/PROVENANCE.md',
];
const needles = [
  'SITE_ANALYTICS',
  'features/analytics',
  'lib/umami',
  'vercel-analytics',
  'vercel-speed-insights',
  'va.vercel-scripts.com',
  'umami.is',
  'trackEvent',
  'captureException',
  'perfObserverGuard',
];
for (const rel of scan) {
  const text = readFileSync(at(rel), 'utf8');
  for (const needle of needles) {
    if (text.includes(needle)) leftovers.push(`${rel} 仍含 ${needle}`);
  }
}
if (leftovers.length) {
  throw new Error(`残留检查失败：\n${leftovers.join('\n')}`);
}

console.log('移除完成：删除 %d 个文件，改写接线文件与文档', DELETED.length);
