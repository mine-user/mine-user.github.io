/**
 * 服务端采集器：把一次访问里的页面/事件批量打到自建统计服务。
 *
 * 与本机 storage.ts 是「双写」而不是替换：看板目前仍读本机，
 * 服务端那份是接完登录看板之后的数据源。服务端不可用不影响本机统计。
 *
 * 四个细节决定了数据干不干净：
 *  - 会话：sessionStorage 存 id，30 分钟滑动过期，与 Umami 同口径；
 *  - 访客：localStorage 存长期 uuid，只为算留存，不拼设备指纹；
 *  - 批量：一次最多 25 条（服务端硬上限），pagehide 时用 beacon 兜底；
 *  - 体：beacon 用纯文本，application/json 会触发预检——beacon 不做预检，直接失败；
 *  - 过滤：DNT、本地开发域名、/analytics 自身都不上报。
 */
import {
  SITE_ANALYTICS_ROUTES,
  SITE_ANALYTICS_SERVER,
  SITE_ANALYTICS_SERVER_ENABLED,
} from '@/config/site/analytics';

const COLLECT_URL = `${SITE_ANALYTICS_SERVER}${SITE_ANALYTICS_ROUTES.collect}`;
const SESSION_KEY = 'analytics:session:v1';
const VISITOR_KEY = 'analytics:visitor:v1';
const SESSION_TTL = 30 * 60 * 1000;
/** 服务端单批上限，超过会被截断 */
const MAX_BATCH = 25;
/** 合并窗口：一次路由切换内的多条事件合成一个请求 */
const FLUSH_DELAY = 1200;

interface SessionDims {
  browser: string | null;
  os: string | null;
  device: string | null;
  screen: string | null;
  language: string | null;
  country: string | null;
}

interface StoredSession {
  id: string;
  touchedAt: number;
  dims: SessionDims;
}

interface Utm {
  source: string | null;
  medium: string | null;
  campaign: string | null;
  term: string | null;
  content: string | null;
}

interface QueuedEvent {
  t: 1 | 2;
  url: string;
  ref: string | null;
  title: string | null;
  host: string | null;
  name?: string;
  utm?: Utm;
}

let queue: QueuedEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let bound = false;

const detectBrowser = (ua: string): string | null => {
  if (/Edg\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/Firefox\//.test(ua)) return 'Firefox';
  if (/Chrome\/|CriOS\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return null;
};

const detectOs = (ua: string): string | null => {
  if (/Windows NT/.test(ua)) return 'Windows';
  if (/Android/.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/Linux/.test(ua)) return 'Linux';
  return null;
};

const detectDevice = (ua: string): string | null => {
  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  if (/Mobi|Android.*Mobile|iPhone/i.test(ua)) return 'mobile';
  return 'desktop';
};

/** 会话维度在浏览器里采集：UA 解析放服务端只是换个人算，不值一次往返 */
function collectDims(): SessionDims {
  const ua = navigator.userAgent;
  return {
    browser: detectBrowser(ua),
    os: detectOs(ua),
    device: detectDevice(ua),
    screen: `${window.screen.width}x${window.screen.height}`,
    language: navigator.language?.slice(0, 35) ?? null,
    // 国家归属交给 CDN/服务端补，客户端拿到的时区不等于国家
    country: null,
  };
}

/**
 * 恒输出 UUID v4 形状。
 * 不用「时间戳+随机串」的短 id：服务端按 uuid 列存，格式不对会被整条丢掉。
 */
const newId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
        const rand = (Math.random() * 16) | 0;
        return (char === 'x' ? rand : (rand & 0x3) | 0x8).toString(16);
      });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readSession(): StoredSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.id || Date.now() - parsed.touchedAt > SESSION_TTL) return null;
    return parsed;
  } catch {
    return null;
  }
}

function ensureSession(): StoredSession | null {
  if (typeof window === 'undefined') return null;
  const existing = readSession();
  const session = existing ?? { id: newId(), touchedAt: Date.now(), dims: collectDims() };
  session.touchedAt = Date.now();
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // 隐私模式禁写：本次仍可上报，只是每次刷新都会被当成新会话
  }
  return session;
}

/**
 * 长期访客标识，只为算留存。
 * 只存一个随机 uuid，不拼 UA/屏幕/字体——那是指纹，会被拦截器当追踪器干掉。
 * localStorage 拿不到（隐私模式/已被清）就返回 null，留存宁可不计也不造假。
 */
function ensureVisitor(): string | null {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing && UUID.test(existing)) return existing;
    const id = newId();
    window.localStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return null;
  }
}

/** 什么情况下干脆不采集（越早退出越省流量） */
function skipped(): boolean {
  if (!SITE_ANALYTICS_SERVER_ENABLED) return true;
  if (typeof window === 'undefined') return true;
  const dnt = navigator.doNotTrack ?? (window as Window & { doNotTrack?: string | null }).doNotTrack;
  if (dnt === '1') return true;
  const host = window.location.hostname;
  // 本地开发 / 预览不看真数据，上报只会脏了库
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

/** UTM 四件套：归因要看具体关键词与创意，不只是来源与媒介 */
function utmOf(search: string): Utm | undefined {
  const params = new URLSearchParams(search);
  const utm: Utm = {
    source: params.get('utm_source'),
    medium: params.get('utm_medium'),
    campaign: params.get('utm_campaign'),
    term: params.get('utm_term'),
    content: params.get('utm_content'),
  };
  const hasAny = Object.values(utm).some(Boolean);
  return hasAny ? utm : undefined;
}

function bind(): void {
  if (bound) return;
  bound = true;
  // 两个都要绑：Safari 移动端不总发 pagehide，Chrome 不总发 visibilitychange
  window.addEventListener('pagehide', () => flushAnalyticsQueue(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAnalyticsQueue(true);
  });
}

function schedule(): void {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    flushAnalyticsQueue(false);
  }, FLUSH_DELAY);
}

function enqueue(event: QueuedEvent): void {
  bind();
  queue.push(event);
  schedule();
}

/**
 * 发送队列。
 * @param useBeacon 页面正在隐藏/卸载：此时只有 beacon 能在文档销毁后把请求送出去
 */
export function flushAnalyticsQueue(useBeacon = false): void {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (!SITE_ANALYTICS_SERVER_ENABLED || queue.length === 0) return;

  const session = ensureSession();
  if (!session) return;

  const batch = queue.splice(0, MAX_BATCH);
  const body = JSON.stringify({
    session: { id: session.id, visitor: ensureVisitor(), ...session.dims },
    events: batch,
  });

  if (useBeacon && typeof navigator.sendBeacon === 'function') {
    navigator.sendBeacon(COLLECT_URL, new Blob([body], { type: 'text/plain;charset=UTF-8' }));
  } else {
    // keepalive 让请求在跳转后仍能完成；失败静默，统计不能影响页面
    void fetch(COLLECT_URL, {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
      body,
      keepalive: true,
    }).catch(() => undefined);
  }

  // 超过一批的剩余事件再排一次，避免丢事件
  if (queue.length > 0) flushAnalyticsQueue(useBeacon);
}

/** 服务端页面浏览（与本机 trackPageView 并行，互不影响） */
export function trackServerPageView(path: string, title?: string): void {
  if (skipped() || path.startsWith('/analytics')) return;
  enqueue({
    t: 1,
    url: `${path}${window.location.search}`,
    ref: document.referrer || null,
    title: (title ?? document.title).slice(0, 500),
    host: window.location.hostname,
    utm: utmOf(window.location.search),
  });
}

/** 服务端自定义事件（暂不存 properties：表里没有列，等看板需要再加） */
export function trackServerEvent(name: string): void {
  if (skipped()) return;
  enqueue({
    t: 2,
    url: `${window.location.pathname}${window.location.search}`,
    ref: null,
    title: null,
    host: window.location.hostname,
    name: name.slice(0, 50),
  });
}
