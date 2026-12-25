/**
 * 打赏：聚合收款码。
 *
 * 内容是站长上传的拉卡拉聚合收款码识别结果 —— 一个微信 / 支付宝各自都能识别
 * 的统一收银链接。纯公开信息，不含任何密钥，可直接内联进前端；到账结果由
 * 微信 / 支付宝 App 自行提示，本站不参与确认（静态托管没有服务端可做回调）。
 *
 * 需要换码时用 NEXT_PUBLIC_DONATION_PAY_URL 覆盖（改完需重新构建）。
 */
const DEFAULT_DONATION_AGGREGATE_PAY_URL =
  'https://q.lakala.com/r/226112300004825288?qrChannel%3D01%26termNo%3DR6388645%26merNo%3D8221620753800LS';

export const DONATION_AGGREGATE_PAY_URL =
  process.env.NEXT_PUBLIC_DONATION_PAY_URL?.trim() || DEFAULT_DONATION_AGGREGATE_PAY_URL;
