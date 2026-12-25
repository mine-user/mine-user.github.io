/**
 * 部署前缀（GitHub Pages 项目站点形如 /mine-user；自定义域名与本地为空串）。
 *
 * 整站只有一种部署形态：GitHub Pages 静态导出（output: 'export'）。静态托管上
 * 没有服务端路由、没有 API、没有响应头，所有需要「按部署形态分叉」的旧开关
 * （NEXT_STATIC_EXPORT / NEXT_PUBLIC_SITE_DEPLOY）已随 Vercel 形态一起移除。
 *
 * 必须读 NEXT_PUBLIC_* 变量：客户端 bundle 只内联 NEXT_PUBLIC_*，
 * CI 与 next.config.ts 用同一个变量决定 basePath。
 */
export const SITE_BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
