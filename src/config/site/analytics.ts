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
 * 自建统计服务（Supabase Edge Function）的基地址。
 *
 * 留空 = 未接入：探测退回同源的 /api/analytics/health（Vercel），
 * GitHub Pages 仍只能看本机数据。
 * 填了 = 两套部署都走它：静态导出的站点也能读到服务端聚合数据。
 *
 * 形式：https://<project-ref>.supabase.co/functions/v1/analytics
 * （Edge Function 部署说明见 supabase/functions/analytics/README.md）
 *
 * 必须写字面量，不能读 process.env：本文件被 ./pwa.ts 引用，
 * 而 pwa.ts 会被 src/app/sw.ts 用 esbuild 单独打包——SW 里没有 process.env，
 * 一旦在此读环境变量，在浏览器里就是 ReferenceError。
 * CSP 白名单与 SW 直连清单都从这一个常量派生，换地址只改这一行。
 */
export const SITE_ANALYTICS_SERVER = '';

/** 是否已接入自建统计服务 */
export const SITE_ANALYTICS_SERVER_ENABLED = SITE_ANALYTICS_SERVER.length > 0;

/** 自建统计服务主机名（SW 直连清单用；未接入时为空串） */
export const SITE_ANALYTICS_SERVER_HOSTNAME = SITE_ANALYTICS_SERVER_ENABLED
  ? new URL(SITE_ANALYTICS_SERVER).hostname
  : '';

/** 自建统计服务的路由约定，与 supabase/functions/analytics 一一对应 */
export const SITE_ANALYTICS_ROUTES = {
  health: '/health',
  collect: '/collect',
  stats: '/stats',
  pageviews: '/pageviews',
  metrics: '/metrics',
} as const;
