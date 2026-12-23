/** 打赏金额档位（公开信息）。凭据走环境变量。 */

/** 单笔最小金额（元），与 zod 校验、支付网关下限一致 */
export const DONATION_MIN_AMOUNT = 1;
/** 单笔最大金额（元） */
export const DONATION_MAX_AMOUNT = 10000;
/** 订单标题 */
export const DONATION_SUBJECT = '打赏支持';

/**
 * 聚合收款码内容（电脑端生成二维码、移动端跳转共用）。
 *
 * 来自站长上传的拉卡拉聚合收款码识别结果：一个微信 / 支付宝各自识别的统一
 * 收银链接。纯公开信息，不含任何密钥，可直接内联进前端；付款结果由微信 /
 * 支付宝 App 自行提示，本站不参与到账确认。可用 NEXT_PUBLIC_DONATION_PAY_URL
 * 覆盖（改完需重新构建）。
 */
const DEFAULT_DONATION_AGGREGATE_PAY_URL =
  'https://q.lakala.com/r/226112300004825288?qrChannel%3D01%26termNo%3DR6388645%26merNo%3D8221620753800LS';

export const DONATION_AGGREGATE_PAY_URL =
  process.env.NEXT_PUBLIC_DONATION_PAY_URL?.trim() || DEFAULT_DONATION_AGGREGATE_PAY_URL;
