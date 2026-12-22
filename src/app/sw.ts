
/// <reference lib="esnext" />
/// <reference lib="webworker" />

import { defaultCache } from '@serwist/turbopack/worker';
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { NetworkOnly, Serwist } from 'serwist';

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

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: SITE_PWA.skipWaiting,
  clientsClaim: SITE_PWA.clientsClaim,
  navigationPreload: SITE_PWA.navigationPreload,
  runtimeCaching: [
    // 网易云音乐音频必须直连网络：defaultCache 末尾的「所有跨域请求」规则会用 NetworkFirst
    // 并尝试写入 Cache API，而 Cache API 无法缓存 206 Partial Content，SW 转发还可能丢失
    // Range 头，导致 <audio> 报 MEDIA_ERR_SRC_NOT_SUPPORTED（code 4）。媒体流不进 SW 缓存。
    {
      matcher: ({ url, sameOrigin, request }) =>
        !sameOrigin &&
        (request.destination === 'audio' ||
          url.hostname.endsWith('.126.net')),
      // 直连网络、不进缓存；请求失败（如直链过期）时返回 Response.error() 交给 <audio> 的
      // onError 处理，避免 NetworkOnly 抛出未捕获的 no-response 报错。
      handler: async ({ request }) => {
        try {
          return await fetch(request);
        } catch {
          return Response.error();
        }
      },
    },
    // 支付、留言与状态接口必须实时：放在 defaultCache 之前，避免落入通用 NetworkFirst 缓存。
    // Pages 版 API 前缀带部署 basePath（__BASE_PATH__）；构建期预生成的静态 JSON
    // （歌单/歌词/捐赠配置）排除在外，让它们落入 defaultCache 享受离线缓存。
    {
      matcher: ({ sameOrigin, url: { pathname } }) =>
        sameOrigin &&
        pathname.startsWith(`${__BASE_PATH__}${SITE_PWA.apiPrefix}`) &&
        !pathname.endsWith('.json'),
      handler: new NetworkOnly(),
    },
    // 统计脚本与上报接口（script.js / recorder.js / /api/event 等）直连网络：
    // defaultCache 末尾的「所有跨域请求」规则用 NetworkFirst，统计服务网络抖动时
    // SW 会抛 no-response 未捕获错误（FetchEvent ... network error response），
    // 且缓存第三方脚本无离线价值。直连后失败由浏览器自行处理，不再有 SW 报错。
    {
      matcher: ({ url, sameOrigin }) =>
        !sameOrigin && SITE_PWA.analyticsHostnames.includes(url.hostname),
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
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
