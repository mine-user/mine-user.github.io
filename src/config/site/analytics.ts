import { SITE_DOMAIN, SITE_HOSTNAME } from './identity';

/** 是否启用 Umami 统计；false 时不加载脚本、不输出 preconnect、CSP / SW 也不放行 Umami 域名 */
export const SITE_ANALYTICS_ENABLED = false;

/** Umami 服务端地址，同时用于 <link rel="preconnect"> */
export const SITE_ANALYTICS_URL = 'https://umami.zhang-wentao.tech';
/** Umami website id（本身就是公开脚本参数） */
export const SITE_ANALYTICS_WEBSITE_ID = '47b87a5e-45cf-4c01-877e-ba62a1ec0b1b';
/** 统计域名白名单，由站点域名自动派生 */
export const SITE_ANALYTICS_DOMAINS = `${SITE_HOSTNAME},${SITE_DOMAIN}`;

/**
 * 自建统计服务（Supabase Edge Function，泊山引擎托管版）的基地址。
 *
 * 填了 = 两套部署（Vercel / GitHub Pages）都走它：静态导出的站点也能读到服务端聚合数据。
 * 留空 = 未接入：Vercel 退回同源 /api/analytics/health，Pages 只能看本机数据。
 *
 * 必须写字面量，不能读 process.env：本文件被 ./pwa.ts 引用，
 * 而 pwa.ts 会被 src/app/sw.ts 用 esbuild 单独打包——SW 里没有 process.env，
 * 一旦在此读环境变量，在浏览器里就是 ReferenceError。
 * CSP 白名单与 SW 直连清单都从这一个常量派生，换地址只改这一行。
 */
export const SITE_ANALYTICS_SERVER =
  'https://br-happy-cow-d72f3970.supabase.aidap-global.cn-beijing.volces.com/functions/v1/analytics';

/** 是否已接入自建统计服务 */
export const SITE_ANALYTICS_SERVER_ENABLED = SITE_ANALYTICS_SERVER.length > 0;

/** 自建统计服务主机名（SW 直连清单用；未接入时为空串） */
export const SITE_ANALYTICS_SERVER_HOSTNAME = SITE_ANALYTICS_SERVER_ENABLED
  ? new URL(SITE_ANALYTICS_SERVER).hostname
  : '';

/**
 * Supabase 项目基地址：从 Edge Function 地址反推（去掉 /functions/v1/<name>）。
 * 登录（GoTrue）与 PostgREST 都在项目根路径下，不必再配一个常量。
 */
export const SITE_ANALYTICS_SUPABASE_URL = SITE_ANALYTICS_SERVER.replace(
  /\/functions\/v1\/[^/]+\/?$/,
  '',
);

/**
 * Supabase anon key。
 * 它按设计就是公开的（会进入前端包），真正的权限由 RLS 与 Edge Function 的
 * 管理员校验决定；绝不能把 service_role key 填在这里。
 */
export const SITE_ANALYTICS_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1wbGF0Zm9ybSIsInJvbGUiOiJhbm9uIiwiZXhwIjozNjk1NDczMDUxfQ.CJz2ZHjjIhHiD7vTId8n9z93U4-eZl0SddCyTA-nBRQ';

/** 自建统计服务的路由约定，与 supabase/functions/analytics 一一对应 */
export const SITE_ANALYTICS_ROUTES = {
  health: '/health',
  collect: '/collect',
  stats: '/stats',
  pageviews: '/pageviews',
  metrics: '/metrics',
  active: '/active',
  entry: '/entry',
  exit: '/exit',
  channels: '/channels',
  funnel: '/funnel',
  retention: '/retention',
  share: '/share',
  public: '/public',
  goal: '/goal',
} as const;
