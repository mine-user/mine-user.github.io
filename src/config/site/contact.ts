/**
 * Pages 版留言直连 Webhook 的公开配置。
 *
 * GitHub Pages 没有服务端运行时，留言改为由浏览器直接 POST 到 Webhook
 * （当前适配飞书自定义机器人：open.feishu.cn 返回 Access-Control-Allow-Origin: *，
 * 允许带 Content-Type 的跨域预检，前端直连可用）。
 * NEXT_PUBLIC_* 会被内联进公开 JS，地址与签名密钥任何访客都能提取——这是纯静态
 * 托管直连的固有代价；安全边界交给飞书机器人的安全设置（签名校验 / 自定义关键词）
 * 以及前端蜜罐校验。
 *
 * 未配置地址时 Pages 版保持旧行为：前端短路并提示「留言功能仅在主站可用」。
 */
const rawWebhookUrl = process.env.NEXT_PUBLIC_CONTACT_WEBHOOK_URL?.trim() ?? '';

function normalizeHttpUrl(value: string): string {
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? value : '';
  } catch {
    return '';
  }
}

export const CONTACT_WEBHOOK_URL = normalizeHttpUrl(rawWebhookUrl);

/** 飞书机器人「签名校验」密钥（可选；未开启签名校验时留空） */
export const CONTACT_WEBHOOK_SECRET = process.env.NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET?.trim() ?? '';

/** Webhook 源站，供 CSP connect-src 放行（Pages 版以 meta 下发 CSP） */
export const CONTACT_WEBHOOK_ORIGIN = (() => {
  if (!CONTACT_WEBHOOK_URL) return '';
  try {
    return new URL(CONTACT_WEBHOOK_URL).origin;
  } catch {
    return '';
  }
})();
