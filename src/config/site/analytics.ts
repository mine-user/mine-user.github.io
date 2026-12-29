/**
 * 第三方访问分析配置。
 *
 * Microsoft Clarity Project ID 是浏览器端公开标识，不是服务端密钥。
 * 留空时不输出 Clarity 引导脚本；也可以通过构建变量覆盖或关闭默认值。
 */
const CLARITY_PROJECT_ID_DEFAULT = '100qxr36k3c';

export const SITE_CLARITY_PROJECT_ID =
  process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID?.trim() ||
  CLARITY_PROJECT_ID_DEFAULT;

/**
 * Clarity 官方 CSP 要求：
 * https://learn.microsoft.com/zh-cn/clarity/setup-and-installation/clarity-csp
 *
 * 页面已有 `'unsafe-inline'`，因此这里只补充外链脚本与上报域名；
 * 图片域名由现有 `img-src https:` 兜底。
 */
export const CLARITY_CSP = {
  script: ['https://www.clarity.ms', 'https://*.clarity.ms', 'https://c.bing.com'],
  connect: ['https://*.clarity.ms', 'https://c.bing.com'],
} as const;
