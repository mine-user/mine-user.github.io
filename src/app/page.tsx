import fontCopyUrl from '@/assets/fonts/douyin-sans-copy.woff2?url';

import Home from '@/features/home/home';
import { publicAssetUrl } from '@/lib/asset-url';

/**
 * 首页：只在这里预加载首屏字体。
 *
 * 为什么需要：首帧内联脚本用 `document.fonts.ready` 决定何时淡出加载遮罩，文案片
 * （`douyin-sans-copy.woff2`，约 85 KB）是首访必定用到的那个文件，所以它在关键路径上。
 * 没有 preload 时，浏览器要等 CSS 下载并解析完才发现它，白等一个 RTT。
 *
 * 为什么只放在首页：根 layout 会给 404 与离线兜底页也挂上这条 preload，而这两页
 * 都不用抖音美好体（离线页固定 system-ui），白白多下一次 85 KB。
 *
 * 地址必须与 CSS 里 `@font-face` 的 `url()` 指向同一个内容哈希文件，否则会下两份；
 * `crossOrigin` 必须写 —— 字体请求是 CORS 模式，不带的 preload 匹配不上。
 */
export default function Page() {
  return (
    <>
      <link
        rel="preload"
        as="font"
        type="font/woff2"
        href={publicAssetUrl(fontCopyUrl)}
        crossOrigin="anonymous"
      />
      <Home />
    </>
  );
}
