import { SITE_DOMAIN, SITE_HOSTNAME } from './identity';

/** 是否启用 Umami 统计；false 时不加载脚本、不输出 preconnect、CSP / SW 也不放行 Umami 域名 */
export const SITE_ANALYTICS_ENABLED = false;

/** Umami 服务端地址，同时用于 <link rel="preconnect"> */
export const SITE_ANALYTICS_URL = 'https://umami.zhang-wentao.tech';
/** Umami website id（本身就是公开脚本参数） */
export const SITE_ANALYTICS_WEBSITE_ID = '47b87a5e-45cf-4c01-877e-ba62a1ec0b1b';
/** 统计域名白名单，由站点域名自动派生 */
export const SITE_ANALYTICS_DOMAINS = `${SITE_HOSTNAME},${SITE_DOMAIN}`;
