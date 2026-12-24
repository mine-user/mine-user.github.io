/**
 * 看板登录：Supabase Auth（GoTrue）REST 客户端。
 *
 * 为什么不用 @supabase/supabase-js：仓库与 Vercel 都用
 * `bun install --frozen-lockfile`，本地没有 bun 就生成不出 lock，
 * 贸然加依赖会让 CI 直接失败。看板只需要「密码登录 / 刷新 / 退出」三个端点。
 *
 * token 落 localStorage（analytics:auth:v1）：看板是自用管理页，
 * 与它要展示的统计数据同属一个信任边界；服务端还会再查 analytics_admin 名单。
 */
import { SITE_ANALYTICS_ANON_KEY, SITE_ANALYTICS_SUPABASE_URL } from '@/config/site/analytics';

const STORAGE_KEY = 'analytics:auth:v1';
/** 提前 60 秒刷新：避免请求发出去的瞬间刚好过期 */
const REFRESH_SKEW_MS = 60_000;

export interface AnalyticsAuthSession {
  accessToken: string;
  refreshToken: string;
  /** 毫秒时间戳；0 表示服务端没给 expires_in */
  expiresAt: number;
  email: string;
}

type GoTrueTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: { email?: string };
  error_description?: string;
  msg?: string;
};

let cache: AnalyticsAuthSession | null = null;
let loaded = false;
let inflight: Promise<AnalyticsAuthSession | null> | null = null;
const listeners = new Set<() => void>();

function publish(next: AnalyticsAuthSession | null): void {
  cache = next;
  for (const listener of listeners) listener();
}

const isExpired = (session: AnalyticsAuthSession): boolean =>
  session.expiresAt > 0 && session.expiresAt - REFRESH_SKEW_MS <= Date.now();

function readStored(): AnalyticsAuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AnalyticsAuthSession>;
    if (!parsed.accessToken || !parsed.refreshToken) return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresAt: Number(parsed.expiresAt ?? 0),
      email: String(parsed.email ?? ''),
    };
  } catch {
    return null;
  }
}

function persist(session: AnalyticsAuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 隐私模式禁写：本次会话内仍可用，刷新后需重新登录
  }
}

function toSession(data: GoTrueTokenResponse): AnalyticsAuthSession {
  if (!data.access_token || !data.refresh_token) {
    throw new Error(data.error_description ?? data.msg ?? 'invalid-auth-response');
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    email: data.user?.email ?? '',
  };
}

async function tokenRequest(path: string, body: unknown): Promise<AnalyticsAuthSession> {
  const response = await fetch(`${SITE_ANALYTICS_SUPABASE_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: SITE_ANALYTICS_ANON_KEY },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as GoTrueTokenResponse;
  if (!response.ok) {
    throw new Error(data.error_description ?? data.msg ?? `auth-${response.status}`);
  }
  return toSession(data);
}

/** useSyncExternalStore 的快照：首次读取时从 localStorage 落地 */
export function getAuthSessionSnapshot(): AnalyticsAuthSession | null {
  if (!loaded && typeof window !== 'undefined') {
    loaded = true;
    const stored = readStored();
    if (stored) {
      cache = stored;
      // 本地有但快过期：后台续期，不阻塞渲染
      if (isExpired(stored)) void refreshAuthSession();
    }
  }
  return cache;
}

/** 订阅即尝试续期（幂等：未登录或不需要刷新时直接返回） */
export function subscribeAuth(listener: () => void): () => void {
  listeners.add(listener);
  void refreshAuthSession();
  return () => {
    listeners.delete(listener);
  };
}

/** 刷新 token；失败即视为登出（密码已改 / 被踢下线 / 项目暂停） */
export async function refreshAuthSession(): Promise<AnalyticsAuthSession | null> {
  if (inflight) return inflight;

  const current = cache ?? readStored();
  if (!current) return null;
  if (!isExpired(current)) {
    if (cache !== current) publish(current);
    return current;
  }

  inflight = (async () => {
    try {
      const next = await tokenRequest('/auth/v1/token?grant_type=refresh_token', {
        refresh_token: current.refreshToken,
      });
      persist(next);
      publish(next);
      return next;
    } catch {
      persist(null);
      publish(null);
      return null;
    }
  })().finally(() => {
    inflight = null;
  });

  return inflight;
}

/** 取值入口：有效则直接给，过期则先续 */
export async function getAuthSession(): Promise<AnalyticsAuthSession | null> {
  if (cache && !isExpired(cache)) return cache;
  return refreshAuthSession();
}

export async function signInWithPassword(
  email: string,
  password: string,
): Promise<AnalyticsAuthSession> {
  const session = await tokenRequest('/auth/v1/token?grant_type=password', { email, password });
  loaded = true;
  persist(session);
  publish(session);
  return session;
}

export async function signOut(): Promise<void> {
  const current = cache ?? readStored();
  persist(null);
  publish(null);
  if (!current) return;
  // 退出失败不影响本地状态：token 很快自然过期
  await fetch(`${SITE_ANALYTICS_SUPABASE_URL}/auth/v1/logout`, {
    method: 'POST',
    headers: { apikey: SITE_ANALYTICS_ANON_KEY, authorization: `Bearer ${current.accessToken}` },
  }).catch(() => undefined);
}
