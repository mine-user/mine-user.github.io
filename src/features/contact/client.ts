import type { ContactInput } from './schema';
import type { ContactResponse } from './types';
import { CONTACT_WEBHOOK_SECRET, CONTACT_WEBHOOK_URL, SITE_NAME, SITE_URL } from '@/config/site';
import {
  buildBotPayload,
  detectProvider,
  isWebhookBodySuccess,
  type NotificationEvent,
  type WebhookProvider,
} from '@/lib/notify/providers';

export class ContactError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ContactError';
  }
}

const WEBHOOK_TIMEOUT_MS = 8_000;

/** 飞书机器人错误码 → 访客可读提示 */
const FEISHU_ERROR_MESSAGES: Record<number, string> = {
  19001: '机器人 Webhook 地址无效，请检查 NEXT_PUBLIC_CONTACT_WEBHOOK_URL',
  19021: '机器人签名校验失败，请检查 NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET',
  19022: '当前请求 IP 不在机器人白名单内，请关闭飞书机器人的 IP 白名单',
  19024: '消息未包含机器人自定义关键词，请调整飞书机器人的关键词设置',
  9499: '飞书接口拒绝了消息格式，请检查页面是否为最新版本',
  11232: '飞书机器人发送过于频繁，请稍后再试',
};

/**
 * 飞书自定义机器人签名：
 * sign = Base64(HMAC-SHA256(key = `${timestamp}\n${secret}`, msg = ""))，timestamp 为秒级。
 */
async function signFeishuRequest(secret: string, timestamp: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`${timestamp}\n${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new Uint8Array());
  const bytes = new Uint8Array(signature);

  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
}

function resolveWebhookError(provider: WebhookProvider, detail: string): string {
  if (provider !== 'feishu') return '提交失败，请稍后重试';

  try {
    const data = JSON.parse(detail) as { code?: number };
    if (typeof data.code === 'number') {
      const mapped = FEISHU_ERROR_MESSAGES[data.code];
      if (mapped) return mapped;
      if (data.code !== 0) return `留言发送失败（飞书错误码 ${data.code}）`;
    }
  } catch {
    // 非 JSON 响应按通用错误处理
  }
  return '提交失败，请稍后重试';
}

/**
 * 静态托管没有 /api 路由，留言由浏览器直接 POST 到站长配置的机器人 Webhook
 * （当前适配飞书自定义机器人：open.feishu.cn 返回 CORS 头，可直连）。
 * 消息体由 buildBotPayload 统一构造（含 toBotSafeText 访客文本消毒）。
 */
async function sendContactViaWebhook(input: ContactInput): Promise<ContactResponse> {
  const provider = detectProvider(CONTACT_WEBHOOK_URL);
  const event: NotificationEvent = {
    type: 'contact',
    title: '收到一条新的留言',
    site: { name: SITE_NAME, url: SITE_URL },
    name: input.name,
    email: input.email,
    content: input.content,
    timestamp: new Date().toISOString(),
  };

  let body = buildBotPayload(provider, event);

  if (provider === 'feishu' && CONTACT_WEBHOOK_SECRET) {
    const timestamp = Math.floor(Date.now() / 1000);
    body = {
      timestamp: String(timestamp),
      sign: await signFeishuRequest(CONTACT_WEBHOOK_SECRET, timestamp),
      ...body,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

  try {
    const response = await fetch(CONTACT_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: controller.signal,
    });

    const detail = (await response.text().catch(() => '')).trim();

    if (!response.ok) {
      throw new ContactError(
        resolveWebhookError(provider, detail),
        response.status,
        'NOTIFY_FAILED',
      );
    }

    // 飞书等机器人 HTTP 200 也可能业务失败（code / errcode 非 0）
    if (provider !== 'generic' && !isWebhookBodySuccess(detail)) {
      throw new ContactError(resolveWebhookError(provider, detail), 502, 'NOTIFY_FAILED');
    }

    return { success: true };
  } catch (error) {
    if (error instanceof ContactError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ContactError('提交超时，请检查网络后重试', 504, 'TIMEOUT');
    }
    throw new ContactError('提交失败，请检查网络后重试', 502, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

export async function sendContact(input: ContactInput): Promise<ContactResponse> {
  // 没有服务端可以兜底：未配置 Webhook 时直接给出明确原因，不发注定失败的请求。
  if (!CONTACT_WEBHOOK_URL) {
    throw new ContactError('留言通道尚未配置，请通过 GitHub 或邮箱联系站长', 503, 'NOT_CONFIGURED');
  }
  return sendContactViaWebhook(input);
}
