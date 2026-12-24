/// <reference lib="esnext" />
/// <reference lib="webworker" />

import { defaultCache } from '@serwist/turbopack/worker';
import type {
  PrecacheEntry,
  RouteMatchCallbackOptions,
  RuntimeCaching,
  SerwistGlobalConfig,
} from 'serwist';
import { CacheFirst, ExpirationPlugin, NetworkOnly, Serwist } from 'serwist';

// SW 由 esbuild 单独编译，不能用 tsconfig 路径别名，使用相对路径引入配置。
import { SITE_PWA } from '../config/site/pwa';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// —— 构建期注入的部署常量（由 service-worker/[path]/route.ts 的 esbuild define 提供）——
// SW 由 esbuild 单独编译，process.env 不会注入，须以 define 写进产物：
// CI 注入空串（自定义域名无前缀）；未注入时仅静态导出才按仓库名推导。
declare const __BASE_PATH__: string;

/** 带内容哈希的构建产物：文件名变则内容变，可以当成不可变资源长期缓存 */
const HASHED_ASSET_PREFIX = `${__BASE_PATH__}/_next/static/`;

/** 与 CDN 侧边缘 TTL 对齐：一年 */
const HASHED_ASSET_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

/**
 * 音频请求完全不经过 Service Worker：
 *  - SW 无法缓存 206 Partial Content，转发还可能丢失 Range 头，导致 <audio> 报
 *    MEDIA_ERR_SRC_NOT_SUPPORTED（code 4）；
 *  - 本地曲库（public/music）音频体积较大，交给浏览器原生缓存与 Range 请求更合适。
 * 通过包装所有 runtimeCaching 规则的 matcher 把这些请求排除在路由之外，交给浏览器原生处理。
 */
function isMediaRequest({ request }: RouteMatchCallbackOptions): boolean {
  return request.destination === 'audio';
}

function matchEntry(
  matcher: RuntimeCaching['matcher'],
  options: RouteMatchCallbackOptions,
): boolean {
  if (typeof matcher === 'function') return Boolean(matcher(options));
  if (matcher instanceof RegExp) return matcher.test(options.url.href);
  return matcher === options.url.href;
}

const runtimeCaching: RuntimeCaching[] = [
  // 支付、留言与状态接口必须实时：放在 defaultCache 之前，避免落入通用 NetworkFirst 缓存。
  // Pages 版 API 前缀带部署 basePath（__BASE_PATH__）；构建期预生成的静态 JSON
  // （歌单/歌词/捐赠配置）排除在外，让它们落入 defaultCache 享受离线缓存。
  {
    matcher: (options) =>
      !isMediaRequest(options) &&
      options.sameOrigin &&
      options.url.pathname.startsWith(`${__BASE_PATH__}${SITE_PWA.apiPrefix}`) &&
      !options.url.pathname.endsWith('.json'),
    handler: new NetworkOnly(),
  },
  // 带哈希的构建产物（JS chunk / CSS / 字体 / 形象纹理）：缓存优先，命中就不再发请求。
  //
  // 为什么要在 defaultCache 之前插这一条：源站是 GitHub Pages，只能统一发
  // Cache-Control: max-age=600；DCDN 的自定义 HTTP 响应头是整域名生效（官方文档：
  // 「该域名下的所有资源都将遵循相同的 HTTP 响应头规则」），缓存规则只改**边缘**
  // 过期时间、不碰浏览器头。于是这些本来就不可变的资源，在浏览器里也只活 10 分钟
  // ——重复访问每次都要重新拿 1.4 MB（字体、chunk、形象纹理）。
  //
  // 这里用 CacheFirst 把浏览器侧这层补上：文件名带内容哈希，不存在拿到旧内容的风险；
  // defaultCache 对同类资源多用 StaleWhileRevalidate，虽然秒出，但后台照样发请求，
  // 该省的字节一个也省不下。
  {
    matcher: (options) =>
      !isMediaRequest(options) &&
      options.sameOrigin &&
      options.url.pathname.startsWith(HASHED_ASSET_PREFIX),
    handler: new CacheFirst({
      cacheName: 'hashed-assets',
      plugins: [
        new ExpirationPlugin({
          maxEntries: 240,
          maxAgeSeconds: HASHED_ASSET_MAX_AGE_SECONDS,
          purgeOnQuotaError: true,
        }),
      ],
    }),
  },
  // defaultCache 各条规则同样排除媒体请求，其余保持原样
  ...defaultCache.map((entry) => ({
    ...entry,
    matcher: (options: RouteMatchCallbackOptions) =>
      !isMediaRequest(options) && matchEntry(entry.matcher, options),
  })),
];

/**
 * 预缓存只收静态资源：HTML 文档每次发版内容都变、文件名却不变，一旦进预缓存就会
 * 长期命中旧内容（旧页面去要已删除的旧哈希资源 → 404）。路由级 HTML 统一交给
 * defaultCache 的网络优先策略，唯一的例外是离线兜底页 —— 它必须离线可读。
 *
 * JS chunk 同样不进预缓存：它们带内容哈希，本来就是不可变资源，由上面那条
 * CacheFirst 规则按需接管即可（首次用到才下，不在 install 阶段替用户全量预下）。
 * HTML 已经不预缓存，离线导航只剩兜底页，再替用户把整站 JS（含 380 KB 的
 * pixi + Live2D）在 install 阶段预先下完，只有成本没有收益，还会让
 * 「首屏之后再加载形象」的延后策略失效。
 */
function keepPrecacheEntry(entry: PrecacheEntry | string): boolean {
  const url = typeof entry === 'string' ? entry : entry.url;
  if (url.endsWith('.js')) return false;
  if (!url.endsWith('.html') && !url.endsWith('/')) return true;
  return url === `${__BASE_PATH__}${SITE_PWA.offlineUrl}/`;
}

const serwist = new Serwist({
  precacheEntries: (self.__SW_MANIFEST ?? []).filter(keepPrecacheEntry),
  skipWaiting: SITE_PWA.skipWaiting,
  clientsClaim: SITE_PWA.clientsClaim,
  navigationPreload: SITE_PWA.navigationPreload,
  runtimeCaching,
  fallbacks: {
    entries: [
      {
        // 离线兜底页规范地址带尾斜杠（与 service-worker 预缓存条目保持一致）：
        // 路由目录为 src/app/offline-fallback.html。
        url: `${__BASE_PATH__}${SITE_PWA.offlineUrl}/`,
        matcher({ request }) {
          return request.destination === 'document';
        },
      },
    ],
  },
});

serwist.addEventListeners();
