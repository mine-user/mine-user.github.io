/**
 * 把构建期的 `?url` 资产地址归一到公开可访问路径。
 *
 * Turbopack 在服务端模块里把 `?url` 资源解析成 `/server/assets/<name>`（编译产物内部
 * 目录，直接请求 404），可公开访问的副本在 `/_next/static/media/<name>`，两者文件名
 * 与内容哈希一致。这里统一改写前缀；已经是公开路径时原样返回（幂等），因此在客户端
 * 模块里调用也安全。
 *
 * 用途：需要在 HTML 里手写资源地址的地方 —— 例如首屏字体的 `<link rel="preload">`
 * 必须与 CSS 里 `@font-face` 的 `url()` 指向**同一个**哈希文件，否则会白下两份。
 */
const PRIVATE_ASSET_PREFIX = /^\/(?:server\/assets|_next\/static\/media)\//;

export function publicAssetUrl(url: string): string {
  return url.replace(PRIVATE_ASSET_PREFIX, '/_next/static/media/');
}
