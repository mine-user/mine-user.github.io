/**
 * 静态资源缓存策略，由 next.config.ts 的 headers() 下发响应头。
 *
 * 部署现状（2026-12-25 实测 https://zhang-wentao.tech）：
 *  - 境内访客经 DNS 中国内地线路进入火山引擎 DCDN，DCDN 回源是 GitHub Pages 的
 *    静态导出（响应里带 X-GitHub-Request-Id / x-github-edge-region，且 /api/* 返回
 *    404 静态页），也就是说当前对外服务的是 Pages 静态版，不是 Vercel 全栈版；
 *  - Vercel 仍负责预览与全栈形态的构建，但那批响应头到不了现在这批访客。
 *
 * headers() 只在能自定义响应头的宿主上生效（Vercel、本地 dev）。GitHub Pages 是纯
 * 静态托管，next.config 的 headers 会被丢弃——构建日志里就有
 * "Specified headers will not automatically work with output: export" 的警告。
 * 所以下面 SITE_CDN_CACHE 的两条只对 Vercel / 本地有意义。
 *
 * `/_next/static/*`（字体、图标、启动图、Live2D 资源等带哈希产物）不在此定义：
 *  - Vercel：Next.js 内置 `public, max-age=31536000, immutable`，原样透传；
 *  - GitHub Pages：固定 `max-age=600` 且无法自定义，带哈希的文件名本该长缓存，
 *    必须在 DCDN 控制台对 `/_next/static/*` 配「忽略源站缓存 TTL（365 天）」
 *    并覆盖浏览器缓存 TTL，否则重访只剩 10 分钟缓存（Lighthouse 的
 *    「使用高效的缓存生命周期」报的就是这一条）。
 */
export const SITE_CDN_CACHE = {
  /** Service Worker 永不缓存；no-transform 防止 CDN 改写脚本 */
  serviceWorker: 'no-cache, no-store, must-revalidate, no-transform',
  /** 支付回调、订单状态与 Webhook 不允许被共享缓存复用 */
  api: 'no-store, no-cache, must-revalidate, private',
} as const;

/**
 * 火山引擎 DCDN 回源约定，仅当回源指向 Vercel 时才有意义。
 *
 * DCDN 控制台「回源 HTTP 请求头」需要配置：
 *  - clientIpHeader = ${client_ip}（DCDN 内置变量，访客真实 IP）
 *  - authHeader     = 与 Vercel 环境变量 DCDN_ORIGIN_SECRET 相同的随机串
 *
 * 回源到 Vercel 后，Vercel 看到的对端是 DCDN 节点，x-forwarded-for / x-real-ip
 * 都是节点 IP；只有携带正确 authHeader 的请求才信任 clientIpHeader，绕过 DCDN
 * 直连 Vercel 的请求无法伪造访客 IP。
 *
 * 当前回源是 GitHub Pages（见文件头），Pages 不读这两个头，clientIpHeader
 * 落到静态托管上不产生效果；只有把回源切回 Vercel 才恢复生效。
 */
export const SITE_DCDN_ORIGIN = {
  clientIpHeader: 'x-dcdn-client-ip',
  authHeader: 'x-dcdn-origin-auth',
} as const;
