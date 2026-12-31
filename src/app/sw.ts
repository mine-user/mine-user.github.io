/// <reference lib="esnext" />
/// <reference lib="webworker" />

import { defaultCache } from '@serwist/turbopack/worker';
import type {
  PrecacheEntry,
  RouteMatchCallbackOptions,
  RuntimeCaching,
  SerwistGlobalConfig,
} from 'serwist';
import { CacheFirst, ExpirationPlugin, Serwist } from 'serwist';

// SW 由 esbuild 单独编译，不能用 tsconfig 路径别名，使用相对路径引入配置。
import { SITE_PWA } from '../config/site/pwa';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

/**
 * 回源连接被重置或响应体中途中断时，Cache.put 读取响应流可能抛出 NetworkError。
 * 此时请求结果可能已经返回给客户端，缓存写入失败只应降级为警告，不应产生未处理
 * Promise rejection；其他缓存错误仍保持默认上报。
 */
function isCachePutNetworkError(reason: unknown): boolean {
  if (!(reason instanceof DOMException) && !(reason instanceof Error)) return false;
  const message = reason.message || String(reason);
  return /Failed to execute 'put' on 'Cache'|Cache\.put\(\).*network error|Cache\.put encountered a network error/i.test(
    message,
  );
}

self.addEventListener('unhandledrejection', (event) => {
  const rejection = event as Event & { reason?: unknown };
  if (!isCachePutNetworkError(rejection.reason)) return;
  event.preventDefault();
  console.warn('[SW] 响应流中断，跳过本次缓存写入：', rejection.reason);
});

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
  // 带哈希的构建产物（JS chunk / CSS / 字体 / 形象纹理）：缓存优先，命中就不再发请求。
  //
  // 为什么要在 defaultCache 之前插这一条：EdgeOne 已为 /_next/static/* 配置长缓存，
  // 但 Service Worker 仍负责 PWA 离线、受控资源的即时命中和重复访问时的请求收敛。
  // 文件名带内容哈希，不存在拿到旧内容的风险；defaultCache 对同类资源多用
  // StaleWhileRevalidate，虽然秒出，但后台照样发请求，该省的字节一个也省不下。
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

/**
 * 上一版遗留的预缓存整包清理。
 *
 * 预缓存缓存名是「前缀 + scope」，不带版本号：新 SW 安装时会在同一个缓存里更新条目，
 * 上一版独有的条目（比如已删页面的 CSS）只在 install 阶段被逐一比对时才会移除。
 * 一旦命名规则、前缀或 scope 变过，旧包就会一直留在用户机器上占空间，也容易让旧文档
 * 继续命中过期条目。这里在 activate 阶段按名清掉。
 *
 * 安全判据：只有当「按当前规则推出的缓存名确实存在于 Cache Storage」时才动手，
 * 这样无论 Serwist 改了命名规则还是我们算错了 scope，都不会误删正在用的缓存。
 */
const PRECACHE_NAME_PREFIX = 'serwist-precache-';
/** 与 Serwist 的命名保持一致：前缀 + 版本 + scope，实测形如 serwist-precache-v2-https://host/ */
const CURRENT_PRECACHE_NAME = `${PRECACHE_NAME_PREFIX}v2-${self.registration.scope}`;

async function dropStalePrecacheCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;
  const names = await caches.keys();
  if (!names.includes(CURRENT_PRECACHE_NAME)) return;
  const stale = names.filter(
    (name) => name.startsWith(PRECACHE_NAME_PREFIX) && name !== CURRENT_PRECACHE_NAME,
  );
  await Promise.all(stale.map((name) => caches.delete(name)));
}

self.addEventListener('activate', (event) => {
  // skipWaiting / clients.claim 由 Serwist 按 SITE_PWA 配置执行，这里只负责清旧包；
  // 清理失败（比如存储被限流）不应影响 SW 接管，降级为一条警告。
  event.waitUntil(
    dropStalePrecacheCaches().catch((reason: unknown) => {
      console.warn('[SW] 旧预缓存清理失败：', reason);
    }),
  );
});
