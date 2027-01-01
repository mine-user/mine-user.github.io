/**
 * 打赏：爱发电创作者页。
 *
 * 桌面端将此页面生成二维码，移动端点击后直接跳转。纯公开链接，不含任何密钥；
 * 付款与到账由爱发电处理，本站不参与确认（静态托管没有服务端可做回调）。
 *
 * 需要换码时用 NEXT_PUBLIC_DONATION_PAY_URL 覆盖（改完需重新构建）。
 */
const DEFAULT_DONATION_AGGREGATE_PAY_URL =
  'https://afdian.com/a/zhang-wentao';

export const DONATION_AGGREGATE_PAY_URL =
  process.env.NEXT_PUBLIC_DONATION_PAY_URL?.trim() || DEFAULT_DONATION_AGGREGATE_PAY_URL;
