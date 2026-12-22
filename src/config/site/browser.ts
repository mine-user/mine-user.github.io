/** 站点支持的最低浏览器版本，与 package.json 的 browserslist 保持一致。 */
export const SITE_BROWSER_MINIMUMS = {
  chrome: 125,
  edge: 125,
  firefox: 126,
  safari: 17.5,
  ios: 17.5,
} as const;

/**
 * 浏览器版本过低提示页的规范路由。路由目录为 src/app/browser-unsupported.html/route.ts，
 * Next 按段名输出到 /browser-unsupported.html（Route Handler，无尾斜杠）。
 * 与 src/scripts/browser-check.js 里的跳转路径及 src/proxy.ts 的放行判断保持一致。
 */
export const SITE_BROWSER_UNSUPPORTED_PATH = '/browser-unsupported.html';
