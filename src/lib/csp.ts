import { CLARITY_CSP, CONTACT_WEBHOOK_ORIGIN, SITE_PWA } from '@/config/site';

/**
 * 页面 CSP 组装的唯一实现，白名单单一来源是 SITE_PWA.csp。
 *
 * 静态托管（GitHub Pages）无法下发响应头，CSP 只能由 layout.tsx 的
 * <meta http-equiv> 下发 —— frame-ancestors / sandbox / report-uri 在 meta 形态
 * 会被浏览器忽略，因此不生成（点击劫持改用 X-Frame-Options 的等效手段：
 * 静态托管没有可下发该头的通道）。
 */
export function buildPageCsp(options?: {
  /** 是否追加 upgrade-insecure-requests（仅生产构建需要，本地 http 调试会打断） */
  allowUpgradeInsecureRequests?: boolean;
}): string {
  const script = [...SITE_PWA.csp.script, ...CLARITY_CSP.script].join(' ');
  const connect = [
    ...SITE_PWA.csp.connectShared,
    CONTACT_WEBHOOK_ORIGIN,
    ...CLARITY_CSP.connect,
  ]
    .filter(Boolean)
    .join(' ');
  const frame = SITE_PWA.csp.frame.join(' ');
  const image = SITE_PWA.csp.imageSrc.join(' ');

  // 'unsafe-eval' 只在开发构建里保留：Next dev 的 HMR / source map 需要它，
  // 生产产物不需要（static export 的运行时不用 eval），去掉后才不是一条可被
  // XSS 放大的松口子。'unsafe-inline' 无法去掉：static export 的 HTML 里有
  // Next 的 bootstrap 内联脚本与站点自有的首帧脚本，Pages 又不能下发响应头给
  // 每次请求生成 nonce，只能是内联放行 + 代码侧严格自控。
  const allowEval = process.env.NODE_ENV !== 'production';

  return [
    "default-src 'self'",
    `script-src 'self'${allowEval ? " 'unsafe-eval'" : ''} 'unsafe-inline' ${script}`.trimEnd(),
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${image} https:`.trimEnd(),
    "media-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${connect}`.trimEnd(),
    "worker-src 'self' blob:",
    frame ? `frame-src ${frame}` : "frame-src 'none'",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    // 站点不嵌入任何插件内容；显式 none 比留给 default-src 更明确
    "object-src 'none'",
    ...(options?.allowUpgradeInsecureRequests ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}
