/**
 * 站点静态资源的构建期 URL。
 *
 * 图片随源码放在 src/assets，静态 import 后由构建器输出到
 * /_next/static/media/<name>.<hash>.png，自带 immutable 缓存。
 *
 * 本文件只被 metadata / manifest / sitemap 等构建期模块引用，
 * 不能进入 Service Worker 的依赖图（sw.ts → pwa.ts）：SW 由 esbuild
 * 单独编译，无法处理图片 import，故 pwa.ts 保持纯字符串配置。
 *
 * 例外：favicon / 站点图标 / 分享图额外在 public/ 下放一份固定文件名副本，
 * 由 SITE_ROOT_ICON_PATHS 指向。搜索引擎（尤其 Bing）只会去域名根取 /favicon.ico，
 * 且对图标 URL 做长期缓存，带内容哈希的构建产物路径每次发版都变，会让它
 * 一直重新发现、长期显示默认地球图标，因此对外暴露的图标必须是稳定地址。
 * public/ 下的副本与 src/assets 中的源文件内容一致，改图时两处一起替换。
 */
import { SPLASH_IMAGES } from '@/assets/launch';
import appleTouch120 from '@/assets/icons/apple-touch-icon-120x120.png';
import appleTouch152 from '@/assets/icons/apple-touch-icon-152x152.png';
import appleTouch167 from '@/assets/icons/apple-touch-icon-167x167.png';
import appleTouch180 from '@/assets/icons/apple-touch-icon.png';
import icon192 from '@/assets/icons/icon-192x192.png';
import icon512 from '@/assets/icons/icon-512x512.png';
import screenshotDesktop from '@/assets/social/screenshot-desktop.png';
import screenshotMobile from '@/assets/social/screenshot-mobile.png';

import { SITE_SOCIAL_IMAGE_SIZE } from './seo';

/** 对外暴露的固定图标地址（public/ 直出，不随构建哈希变化） */
export const SITE_ROOT_ICON_PATHS = {
  /** Bing / Google 会直接请求域名根的这个文件 */
  favicon: '/favicon.ico',
  /** 方图标识，同时作为 JSON-LD 人物头像与搜索结果缩略图候选 */
  icon192: '/icon-192.png',
  icon512: '/icon-512.png',
  /** iOS 主屏图标 */
  appleTouch: '/apple-touch-icon.png',
  /** 分享卡片图 */
  socialImage: '/og-image.png',
} as const;

/** 站点 favicon */
export const SITE_FAVICON_PATH = SITE_ROOT_ICON_PATHS.favicon;

/** 192×192 图标，同时作为 PWA 最小图标与 JSON-LD 人物头像 */
export const SITE_ICON_192_PATH = SITE_ROOT_ICON_PATHS.icon192;

/**
 * 分享卡片主图，尺寸与类型见 seo.ts 的 SITE_SOCIAL_IMAGE_SIZE。
 * 文件本体是 public/og-image.png（与 src/assets/social/og-image.png 同源），
 * 对外地址固定，避免分享卡片与搜索结果缩略图随构建哈希失效。
 */
export const SITE_SOCIAL_IMAGE = {
  path: SITE_ROOT_ICON_PATHS.socialImage,
  ...SITE_SOCIAL_IMAGE_SIZE,
} as const;

/** iOS 主屏图标必须是 PNG 且不透明；首项供不读取 link 标签的抓取服务兜底 */
export const SITE_APPLE_TOUCH_ICONS = [
  { url: appleTouch180.src, sizes: '180x180', type: 'image/png' },
  { url: appleTouch167.src, sizes: '167x167', type: 'image/png' },
  { url: appleTouch152.src, sizes: '152x152', type: 'image/png' },
  { url: appleTouch120.src, sizes: '120x120', type: 'image/png' },
];

/** manifest 的 icons */
export const SITE_PWA_ICONS = [
  { src: icon192.src, sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: icon512.src, sizes: '512x512', type: 'image/png', purpose: 'any' },
] as const;

/** manifest 的 screenshots */
export const SITE_PWA_SCREENSHOTS = [
  { src: screenshotDesktop.src, sizes: '1280x627', type: 'image/png', formFactor: 'wide' },
  { src: screenshotMobile.src, sizes: '390x751', type: 'image/png', formFactor: 'narrow' },
] as const;

/**
 * 取 iOS 启动图 URL：入参为像素尺寸（device-width × 像素比）。
 * 设备表与索引不同步时直接在构建期抛错，避免线上静默缺图。
 */
export function splashImagePath(width: number, height: number): string {
  const key = `${width}x${height}`;
  const image = SPLASH_IMAGES[key];
  if (!image) {
    throw new Error(
      `缺少启动图 src/assets/launch/splash-${key}.png（或 SPLASH_IMAGES 未登记 ${key}）`,
    );
  }
  return image.src;
}