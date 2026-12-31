/**
 * PWA / Service Worker 配置：路径、主题色、注册行为、生命周期与 SW CSP 白名单。
 * SW 源码由 esbuild 单独编译，只能通过相对路径引用本文件——这里必须保持
 * 零静态资源 import、零 process.env 读取；manifest 的图标与截图见 ./assets.ts。
 * 站点只有 GitHub Pages 静态托管一种形态，注册行为见 pwa-registration.tsx。
 */
export const SITE_PWA = {
  /** manifest 的 theme_color / background_color */
  themeColor: '#15161a',
  /** Safari 顶部工具栏着色 */
  browserThemeColor: '#1d1e20',

  /** SW 源码路径（相对仓库根目录） */
  swSrc: 'src/app/sw.ts',
  /**
   * 注册脚本地址：站点根副本（CI 把 out/service-worker/sw.js 复制到 out/sw.js）。
   * Serwist route 产物位于 /service-worker/ 子目录，静态托管会剥离其
   * Service-Worker-Allowed: / 响应头，浏览器据此把脚本最大作用域限制为
   * /service-worker/，注册 scope '/' 必然被拒（SecurityError）；副本位于站点根，
   * 作用域不受限。
   * 注意：本文件被 sw.ts（esbuild 单独编译，读不到 process.env）引用，
   * 必须保持零环境变量读取。
   */
  staticExportSwUrl: '/sw.js',
  /** 作用域：站点根（含子路径部署时的 basePath，由消费方拼接） */
  scope: '/',
  /**
   * 文档请求离线且无缓存时的兜底页。路由目录为 src/app/offline-fallback.html，
   * Next 按段名输出到 /offline-fallback.html；预缓存与 fallback 使用带尾斜杠的
   * 规范地址（见 service-worker/[path]/route.ts 与 sw.ts）。
   */
  offlineUrl: '/offline-fallback.html',
  /**
   * 迁移期要注销的旧 SW 路径（按时间顺序：手写 sw.js、上一版 Serwist 目录、
   * 静态导出误注册的 route 地址）。残留 registration 必须清掉，否则浏览器仍会
   * 尝试更新它并报 404 / scope 错误。注意：/sw.js 是静态导出版的正式注册
   * 地址（staticExportSwUrl），不能出现在清理清单里，否则每次页面加载都会
   * 把刚注册的 SW 注销掉；只清理历史遗留路径。
   */
  legacySwPaths: ['/serwist/sw.js', '/service-worker/sw.js'],
  legacyCachePrefix: 'site-',

  /** 注册行为：关闭自动 reload/history 改写，避免后台恢复时白屏 */
  updateViaCache: 'none' as const,
  cacheOnNavigation: false,
  reloadOnOnline: false,
  /**
   * 新 SW 接管（controllerchange）后让页面跟版刷新一次。
   * 与 reloadOnOnline 不同：只在「本次加载前就已被旧 SW 控制」时触发，且带
   * 60 秒冷却、用户输入中最多让路 45 秒，实现见 features/pwa/sw-update-recovery.ts。
   */
  reloadOnUpdate: true,

  /** SW 生命周期与缓存边界 */
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,

  /**
   * CSP 跨域白名单的单一数据源：src/lib/csp.ts 据此组装页面 CSP，
   * 避免两处手写重复导致漂移。按用途分档：
   *  - script / frame：页面加载 <script> 与 iframe 需要的来源；
   *  - connectShared：页面与 SW 都要 fetch 的来源；
   *  - connectSwOnly：仅 SW 直连的来源（当前为空；如后续有 SW 专用跨域来源可加入）；
   *  - imageSrc：音乐封面等图片资源的显式来源。
   *
   * image-src 仍保留 https: 兜底，以兼容后续新增的外部封面图床。
   */
  csp: {
    script: [],
    frame: [],
    connectShared: [],
    connectSwOnly: [],
    imageSrc: [],
  },
} as const;
