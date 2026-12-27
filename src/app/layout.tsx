import { MusicPlayer } from '@/features/music/music-player';
import { PageRestoreCoordinator } from '@/features/pwa/page-restore-coordinator';
import { PwaRegistration } from '@/features/pwa/pwa-registration';
import { HeadScripts } from '@/components/head-scripts';
import { SiteInteractionGuard } from '@/components/site-interaction/guard';
import { SitePreloader } from '@/components/site-preloader';
import { qqSharingMeta, siteMetadata, siteViewport, structuredData } from '@/config/seo/metadata';
import { SITE_LANG, SITE_PWA } from '@/config/site';
import { buildPageCsp } from '@/lib/csp';

import './globals.css';

export const metadata = siteMetadata;
export const viewport = siteViewport;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // 首帧脚本会给 iOS 主屏应用标记 class（用于状态栏补偿），
    // 该 DOM 变化发生在 hydration 前，React 会当作属性差异报警，这里仅抑制该元素的校验。
    <html lang={SITE_LANG} translate="no" suppressHydrationWarning>
      <head>
        {/* 禁止浏览器把页面自动翻译成其他语言，避免中文文案被改写 */}
        <meta name="google" content="notranslate" />
        {/* 静态托管（GitHub Pages）无法自定义响应头：CSP 只能以 meta 下发
            （frame-ancestors 等仅响应头有效的指令被浏览器忽略，故不生成）。
            移出 Vercel 形态后这里无条件输出，客户端/服务端求值一致，
            hydration 不会改写或移除该标签。 */}
        <meta
          httpEquiv="Content-Security-Policy"
          content={buildPageCsp({ allowUpgradeInsecureRequests: true })}
        />
        {/* 外链 CSS 到达前先铺深色底，避免 iOS 主屏冷启动在原生启动图未命中时
            露出系统默认白底；这只是首帧兜底，不替代 apple-touch-startup-image。 */}
        <style
          dangerouslySetInnerHTML={{
            __html: `html{color-scheme:dark;background-color:${SITE_PWA.themeColor}}body{background-color:${SITE_PWA.themeColor}}`,
          }}
        />
        {/* 点击劫持：frame-ancestors 只能走响应头，静态托管下没有这个通道，
            站点也不提供被嵌入的场景，故不再单独生成。 */}
        <HeadScripts />
        {/* 新字体由 index.css 的 @font-face 按需加载，font-display: swap
            保证首屏先用回退字体绘制，不做预加载以免拖慢关键资源 */}
        {/* QQ Sharing 专用元标签（使用绝对路径更保险） */}
        <meta itemProp="name" content={qqSharingMeta.name} />
        <meta itemProp="image" content={qqSharingMeta.image} />
        <meta name="description" itemProp="description" content={qqSharingMeta.description} />
      </head>
      <body>
        <PwaRegistration>
          <PageRestoreCoordinator />
          <SitePreloader />
          <script
            id="structured-data"
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(structuredData).replace(/</g, '\\\\u003c'),
            }}
          />
          {children}
          <MusicPlayer />
          <SiteInteractionGuard />
        </PwaRegistration>
      </body>
    </html>
  );
}
