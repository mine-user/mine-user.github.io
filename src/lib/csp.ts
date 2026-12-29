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

  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-eval' 'unsafe-inline' ${script}`.trimEnd(),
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
    ...(options?.allowUpgradeInsecureRequests ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}
