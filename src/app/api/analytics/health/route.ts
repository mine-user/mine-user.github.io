/**
 * 统计服务健康探测端点（双部署适配检测的服务端一侧）。
 *
 * 路由的「存在性」本身就是信号：GitHub Pages 构建前 CI 会 `rm -rf src/app/api`
 * （见 .github/workflows/main.yml），这个 handler 在静态产物里根本不存在，
 * 客户端探测拿到 404 后自动降级为本机数据，不需要额外的构建期开关。
 *
 * 当前是 skeleton：只交接口约定（backend / persistence / capabilities），还没有数据库。
 * 接库（Neon / D1 / Turso）之后把 persistence 置 true、capabilities 置 true 即可，
 * 客户端不用改 —— 它只认这几个字段。
 */
export const dynamic = 'force-dynamic';

const HEALTH = {
  ok: true,
  backend: 'skeleton',
  persistence: false,
  capabilities: { collect: false, query: false },
} as const;

export function GET(): Response {
  return Response.json(HEALTH, {
    headers: {
      // 探测结果绑定当前部署，不能被 CDN / 浏览器缓存，否则接库后会一直读到旧值
      'Cache-Control': 'no-store, max-age=0',
      'X-Analytics-Backend': HEALTH.backend,
    },
  });
}
