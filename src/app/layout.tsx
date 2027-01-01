import { MusicPlayer } from '@/features/music/music-player';
import { WebMcpPageTools } from '@/features/webmcp/webmcp-page-tools';
import { PageRestoreCoordinator } from '@/features/pwa/page-restore-coordinator';
import { PwaRegistration } from '@/features/pwa/pwa-registration';
import { ClarityAnalytics } from '@/components/analytics/clarity-analytics';
import { HeadScripts } from '@/components/head-scripts';
import { SiteInteractionGuard } from '@/components/site-interaction/guard';
import { qqSharingMeta, siteMetadata, siteViewport, structuredData } from '@/config/seo/metadata';
import { SITE_BASE_PATH, SITE_LANG, WEBMCP_ORIGIN_TRIAL_TOKENS } from '@/config/site';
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
        {/* WebMCP Origin Trial：必须在初始 HTML 的 head 中提前提供；
            不同浏览器的 token 互不通用，因此按 token 分别输出。 */}
        {WEBMCP_ORIGIN_TRIAL_TOKENS.map((token) => (
          <meta key={token} httpEquiv="origin-trial" content={token} />
        ))}
        {/* 静态托管（GitHub Pages）无法自定义响应头：CSP 只能以 meta 下发
            （frame-ancestors 等仅响应头有效的指令被浏览器忽略，故不生成）。
            移出 Vercel 形态后这里无条件输出，客户端/服务端求值一致，
            hydration 不会改写或移除该标签。 */}
        <meta
          httpEquiv="Content-Security-Policy"
          content={buildPageCsp({ allowUpgradeInsecureRequests: true })}
        />
        {/* 点击劫持：frame-ancestors 只能走响应头，静态托管下没有这个通道，
            站点也不提供被嵌入的场景，故不再单独生成。 */}
        <HeadScripts />
        {/* Microsoft Clarity 行为分析：外链脚本异步加载，不阻塞首屏。 */}
        <ClarityAnalytics />
        {/* AI 代理发现站点说明：llms.txt 是社区约定，不是搜索排名信号。 */}
        <link rel="describedby" href={`${SITE_BASE_PATH}/llms.txt`} />
        {/* 新字体由 index.css 的 @font-face 按需加载，font-display: swap
            保证首屏先用回退字体绘制，不做预加载以免拖慢关键资源 */}
        {/* QQ Sharing 专用 Microdata（使用绝对路径更保险）。
            不要在这里再写 name="description"：Next metadata 已输出唯一的 SEO description，
            重复 name 会被搜索引擎识别为多个 meta description。 */}
        <meta itemProp="name" content={qqSharingMeta.name} />
        <meta itemProp="image" content={qqSharingMeta.image} />
        <meta itemProp="description" content={qqSharingMeta.description} />
      </head>
      {/* body 加 suppressHydrationWarning：扩展/翻译插件会在水合前改动 body 的
          属性与内联样式，这类差异会让 React 判定水合失败并把整棵树重建。 */}
      <body suppressHydrationWarning>
        {/* 站点所有节点都收在这一个外壳里（display: contents，不产生额外盒子，
            布局仍与原来的 body 直接子节点一致）。body 上除这个外壳、Portal
            （data-slot）、非渲染标签之外的直接子元素因此只可能来自浏览器扩展，
            由 index.css 统一排除出布局。 */}
        <div className="site-root" id="site-root">
          <PwaRegistration>
            <PageRestoreCoordinator />
            <script
              id="structured-data"
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify(structuredData).replace(/</g, '\\\\u003c'),
              }}
            />
            {children}
            <MusicPlayer />
            <WebMcpPageTools />
            <SiteInteractionGuard />
          </PwaRegistration>
        </div>
      </body>
    </html>
  );
}
