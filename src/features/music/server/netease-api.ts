/**
 * 网易云音乐服务端客户端（项目内直连，无需部署外部 API 服务）。
 *
 * 鉴权：用网易云账号（NETEASE_USER + NETEASE_PASSWORD，手机号或邮箱）登录换取 Cookie
 * （MUSIC_U / __csrf 等）并在进程内缓存；后续请求自动带 Cookie，遇到未登录错误（301/302）
 * 自动重新登录一次。也可直接配置 NETEASE_COOKIE 跳过登录（触发网易风控时推荐）。
 *
 * 登录实现对齐 MFC-Creations/NeteaseCloudMusicApi：
 *  - 手机号登录走 weapi：POST /weapi/w/login/cellphone
 *    （type=1、https=true、remember=true、secureCaptcha，MD5 密码；Web 端 UA/Referer +
 *    完整设备 Cookie 与 NMTID；不发送空 csrf_token，避免被判为旧客户端返回 502）；
 *  - 邮箱登录走 eapi：POST /eapi/w/login（type=0、https=true、rememberLogin=true）；
 *  - 其余接口（歌单、播放、歌词）统一走 eapi（AES-128-ECB + md5 校验），携带设备 header。
 * 加密实现见 ./netease-crypto.ts。
 *
 * 网络环境风控：海外 / 云服务器 IP 会被网易判为「网络环境存在安全风险」（code 8810 / 460 等）。
 * 默认启用随机国内 IP（ENABLE_RANDOM_CN_IP 默认 true，按 china-ip-ranges.json 权重生成并进程内固定）；
 * 可用 NETEASE_REAL_IP 显式指定国内 IP（优先），或 ENABLE_RANDOM_CN_IP=false 关闭。
 *
 * 只在服务端调用：浏览器受页面 CSP `connect-src 'self'` 限制，只请求同源 `/api/music/*`；
 * 拿到的音频直链再交给浏览器直连网易云 CDN（media-src 允许 https:）。
 */
import { randomBytes } from 'node:crypto';

import { envStr } from '@/config/env';
import type { MusicQuality, MusicTrack } from '@/config/site/music';
import { logger } from '@/lib/logger';

import { eapiEncrypt, md5Hex, weapiEncrypt } from './netease-crypto';
import { generateDeviceId, generateRandomChineseIp } from './netease-data';

/** 歌曲 ID 格式校验：纯数字 */
export const MUSIC_ID_RE = /^\d{1,20}$/;
/** 歌单 ID 格式校验：纯数字 */
export const PLAYLIST_ID_RE = /^\d{1,20}$/;

/** eapi 网关域名（与 NeteaseCloudMusicApi config.json 的 eapiDomain 一致） */
const EAPI_DOMAIN = 'https://interfacepc.music.163.com';
/** eapi 客户端 UA */
const EAPI_UA = 'NeteaseMusic 9.0.90/5038 (iPhone; iOS 16.2; zh_CN)';
/** weapi（Web 端）域名与 UA，对齐 MFC-Creations/NeteaseCloudMusicApi 的 weapi 配置 */
const MUSIC_DOMAIN = 'https://music.163.com';
const WEAPI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0';
/** 桌面客户端设备信息（对齐 NeteaseCloudMusicApi request.js 的 osMap.pc） */
const DEVICE = {
  os: 'pc',
  appver: '3.1.17.204416',
  osver: 'Microsoft-Windows-10-Professional-build-19045-64bit',
  channel: 'netease',
} as const;
/** 登录态缓存时长（真正失效由接口 301/302 触发重新登录） */
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;
/** 登录失败冷却时间：避免每次请求都重复打登录接口加重网易风控 */
const LOGIN_FAILURE_COOLDOWN_MS = 60 * 1000;
/** 登录返回这些 code 时属于网易 IP / 环境风控，需要给出专门提示 */
const RISK_LOGIN_CODES = new Set([460, 8810, 8821, 10003]);
/** 网易云请求超时（毫秒）：避免云端 CI 网络异常时请求无限挂起 */
const REQUEST_TIMEOUT_MS = 10_000;

/** 读取布尔型环境变量：未设置取默认值，支持 true/1 与 false/0 */
function envFlag(name: string, fallback: boolean): boolean {
  const raw = envStr(name).toLowerCase();
  if (!raw) return fallback;
  return raw === 'true' || raw === '1';
}

/**
 * 解析用于 X-Real-IP / X-Forwarded-For 的国内 IP（懒求值，首次请求时确定并在进程内固定）：
 *  - NETEASE_REAL_IP 显式指定优先；
 *  - ENABLE_RANDOM_CN_IP（默认 true）时使用按权重随机生成的国内 IP（来自 china-ip-ranges.json）；
 *  - 设为 false 时关闭伪造，使用服务器真实出口 IP。
 */
/** 校验 IPv4（NETEASE_REAL_IP 只接受合法 IPv4，避免错误配置导致注入失效） */
function isValidIpv4(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

let resolvedRealIp: string | undefined;
function getRealIp(): string {
  if (resolvedRealIp !== undefined) return resolvedRealIp;
  const explicit = envStr('NETEASE_REAL_IP');
  const useRandom = envFlag('ENABLE_RANDOM_CN_IP', true);
  if (explicit && isValidIpv4(explicit)) {
    resolvedRealIp = explicit;
  } else {
    if (explicit) {
      logger.warn('[music] NETEASE_REAL_IP 不是合法 IPv4，已忽略', { value: explicit });
    }
    resolvedRealIp = useRandom ? generateRandomChineseIp() : '';
  }
  return resolvedRealIp;
}

/** 重新生成随机国内 IP（显式且合法的 NETEASE_REAL_IP 不受影响），用于遇到风控后换 IP 重试 */
function refreshRealIp(): void {
  const explicit = envStr('NETEASE_REAL_IP');
  if (explicit && isValidIpv4(explicit)) return;
  resolvedRealIp = undefined;
}

export class MusicApiError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'MusicApiError';
    this.code = code;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickStr(obj: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}

function pickNum(obj: Record<string, unknown>, keys: readonly string[]): number | undefined {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return undefined;
}

/** 兼容 `{data: {...}}` 包装：取内层对象，否则返回原对象 */
function unwrap(root: unknown): Record<string, unknown> | undefined {
  if (!isPlainObject(root)) return undefined;
  return isPlainObject(root.data) ? root.data : root;
}

/* ------------------------------ Cookie / 会话 ------------------------------ */

function parseCookie(cookie: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of cookie.split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) out[key] = value;
  }
  return out;
}

function getSetCookies(res: Response): string[] {
  const headers = res.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === 'function') {
    const list = headers.getSetCookie();
    if (list.length > 0) return list;
  }
  const combined = res.headers.get('set-cookie');
  if (!combined) return [];
  return combined
    .split(/,(?=\s*[^;=]+=)/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function extractCookiePairs(setCookies: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const raw of setCookies) {
    const pair = raw.split(';')[0] ?? '';
    const index = pair.indexOf('=');
    if (index > 0) {
      map[pair.slice(0, index).trim()] = pair.slice(index + 1).trim();
    }
  }
  return map;
}

/* ------------------------------ 设备指纹 / NMTID ------------------------------ */

function randomLowerLetters(length: number): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

/**
 * 进程级稳定的设备指纹 Cookie：同一实例的请求看起来像同一台老客户端，
 * 避免每次请求都是全新设备触发风控（字段对齐 NeteaseCloudMusicApi processCookieObject）。
 */
const DEVICE_IDENTITY: Record<string, string> = (() => {
  const nuid = randomBytes(16).toString('hex');
  const now = Date.now();
  return {
    _ntes_nuid: nuid,
    _ntes_nnid: `${nuid},${now}`,
    WNMCID: `${randomLowerLetters(6)}.${now}.01.0`,
    WEVNSM: '1.0.0',
    __remember_me: 'true',
    ntes_kaola_ad: '1',
    deviceId: generateDeviceId(),
    os: DEVICE.os,
    osver: DEVICE.osver,
    channel: DEVICE.channel,
    appver: DEVICE.appver,
  };
})();

/**
 * NMTID：由服务端在首个不带 NMTID 的 eapi 响应里下发，拿到后全局复用；
 * 拿不到时本地生成一个（`00O` + 38 位 hex）兜底。
 */
let nmtid = '';

interface Session {
  cookies: Record<string, string>;
  expiresAt: number;
}

let session: Session | null = null;
let loginPromise: Promise<Session> | null = null;
/** 最近一次密码登录失败：冷却期内直接复用错误，不再重复请求登录接口 */
let loginFailure: { error: MusicApiError; until: number } | null = null;

/** 是否配置了可用于自动登录的账号 */
function hasAccount(): boolean {
  return Boolean(envStr('NETEASE_USER') && envStr('NETEASE_PASSWORD'));
}

interface RawResponse {
  body: Record<string, unknown>;
  setCookies: string[];
}

/** 将 Cookie 对象序列化为请求头：key 与 value 都做 URL 编码（对齐 MFC createHeaderCookie） */
function encodeHeaderCookie(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('; ');
}

/** 发送表单 POST 并解析 JSON，同时采集 Set-Cookie / NMTID */
async function postForm(
  url: string,
  headers: Record<string, string>,
  body: string,
): Promise<RawResponse> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    throw new MusicApiError(
      'UPSTREAM_FAILED',
      timedOut ? '网易云音乐服务请求超时' : '网易云音乐服务不可达',
    );
  }
  if (!res.ok) {
    throw new MusicApiError('UPSTREAM_FAILED', `上游请求失败：${res.status}`);
  }

  const setCookies = getSetCookies(res);
  const issued = extractCookiePairs(setCookies);
  if (issued.NMTID) {
    nmtid = issued.NMTID;
  } else if (!nmtid) {
    // 服务端未下发时本地生成，后续请求复用
    nmtid = `00O${randomBytes(19).toString('hex')}`;
  }

  let parsed: unknown;
  try {
    parsed = (await res.json()) as unknown;
  } catch {
    throw new MusicApiError('UPSTREAM_FAILED', '上游响应不是合法 JSON');
  }
  return {
    body: isPlainObject(parsed) ? parsed : {},
    setCookies,
  };
}

/** 海外 / 云服务器 IP 会被网易判为环境风险，通过国内 IP 头绕过（realIP 方案） */
function realIpHeaders(): Record<string, string> {
  const realIp = getRealIp();
  return realIp ? { 'x-real-ip': realIp, 'x-forwarded-for': realIp } : {};
}

/**
 * 发送一次 eapi 请求：POST ${EAPI_DOMAIN}/eapi/<path>，表单参数为加密后的 params。
 * 设备 header 同时进入 Cookie（与官方客户端一致）与加密载荷（参与签名）。
 */
async function eapiPost(
  path: string,
  data: Record<string, unknown>,
  cookies: Record<string, string>,
): Promise<RawResponse> {
  const now = Date.now();
  const header: Record<string, string> = {
    osver: DEVICE.osver,
    deviceId: cookies.deviceId ?? DEVICE_IDENTITY.deviceId,
    os: DEVICE.os,
    appver: DEVICE.appver,
    versioncode: '140',
    mobilename: '',
    buildver: String(now).slice(0, 10),
    resolution: '1920x1080',
    __csrf: cookies.__csrf ?? '',
    channel: DEVICE.channel,
    requestId: `${now}_${String(Math.floor(Math.random() * 1000)).padStart(4, '0')}`,
    ...(cookies.MUSIC_U ? { MUSIC_U: cookies.MUSIC_U } : {}),
    ...(cookies.MUSIC_A ? { MUSIC_A: cookies.MUSIC_A } : {}),
    ...(cookies.NMTID ? { NMTID: cookies.NMTID } : {}),
  };

  // eapi 签名的 url 固定为 /api/<path> 形式（实际请求地址是 /eapi/<path>）
  const uri = `/api/${path}`;
  const { params } = eapiEncrypt(uri, { ...data, header, e_r: false });
  return postForm(
    `${EAPI_DOMAIN}/eapi/${path}`,
    {
      'content-type': 'application/x-www-form-urlencoded',
      cookie: encodeHeaderCookie(header),
      'user-agent': EAPI_UA,
      accept: 'application/json, text/plain, */*',
      ...realIpHeaders(),
    },
    new URLSearchParams({ params }).toString(),
  );
}

/**
 * 发送一次 weapi 请求：POST ${MUSIC_DOMAIN}/weapi/<path>。
 * 用于手机号登录（对齐 MFC-Creations/NeteaseCloudMusicApi 的 login_cellphone 实现）：
 * Web 端 UA + Referer、完整设备 Cookie 与 NMTID；csrf_token 为空时不下发该字段。
 */
async function weapiPost(
  path: string,
  data: Record<string, unknown>,
  cookies: Record<string, string>,
): Promise<RawResponse> {
  const csrf = cookies.__csrf ?? '';
  // 始终附带 csrf_token（空串也保留），与 MFC-Creations/NeteaseCloudMusicApi 的 weapi 载荷一致
  const payload = { ...data, csrf_token: csrf };
  const { params, encSecKey } = weapiEncrypt(payload);
  return postForm(
    `${MUSIC_DOMAIN}/weapi/${path}`,
    {
      'content-type': 'application/x-www-form-urlencoded',
      referer: `${MUSIC_DOMAIN}/`,
      cookie: encodeHeaderCookie(cookies),
      'user-agent': WEAPI_UA,
      accept: 'application/json, text/plain, */*',
      ...realIpHeaders(),
    },
    new URLSearchParams({ params, encSecKey }).toString(),
  );
}

async function performLogin(): Promise<Session> {
  // 1) 直接指定 Cookie：跳过账号登录（密码登录触发风控时推荐）
  const staticCookie = envStr('NETEASE_COOKIE');
  if (staticCookie) {
    return {
      cookies: { ...DEVICE_IDENTITY, ...parseCookie(staticCookie) },
      expiresAt: Date.now() + SESSION_TTL_MS,
    };
  }

  // 2) 未配置账号：游客态，公开接口仍可尝试，需要登录时再报错提示
  const user = envStr('NETEASE_USER');
  const password = envStr('NETEASE_PASSWORD');
  if (!user || !password) {
    return { cookies: { ...DEVICE_IDENTITY }, expiresAt: Date.now() + SESSION_TTL_MS };
  }

  // 3) 账号登录（对齐 MFC-Creations/NeteaseCloudMusicApi）：
  //    手机号走 weapi /weapi/w/login/cellphone；邮箱走 eapi /eapi/w/login
  const isEmail = user.includes('@');
  const baseCookies = { ...DEVICE_IDENTITY, ...(nmtid ? { NMTID: nmtid } : {}) };
  const { body, setCookies } = isEmail
    ? await eapiPost(
        'w/login',
        {
          type: '0',
          https: 'true',
          username: user,
          password: md5Hex(password),
          rememberLogin: 'true',
        },
        baseCookies,
      )
    : await weapiPost(
        'w/login/cellphone',
        {
          type: '1',
          https: 'true',
          phone: user,
          countrycode: envStr('NETEASE_COUNTRY_CODE') || '86',
          password: md5Hex(password),
          remember: 'true',
          secureCaptcha: '',
        },
        baseCookies,
      );
  const code = pickNum(body, ['code']);
  if (code !== 200) {
    // 网易云登录常见失败码：501 账号不存在 / 502 账号或密码错误（部分场景上游不返回 msg）
    const upstreamMsg = pickStr(body, ['msg', 'message']);
    const msg =
      upstreamMsg ??
      (code === 501 || code === 502 ? '账号或密码错误或账号不存在' : '登录失败');
    const isRisk = code !== undefined && RISK_LOGIN_CODES.has(code);
    const isCredentialError = code === 501 || code === 502;
    const hint = isRisk
      ? '；触发网易风控，密码登录可能受限，请在浏览器登录 music.163.com 后复制 Cookie 配置 NETEASE_COOKIE，或配置 NETEASE_REAL_IP 指定国内 IP'
      : isCredentialError
        ? '；请核对 NETEASE_USER / NETEASE_PASSWORD，或改用 NETEASE_COOKIE'
        : '';
    throw new MusicApiError(
      'LOGIN_FAILED',
      `网易云账号登录失败：${msg}${code !== undefined ? `（code ${code}）` : ''}${hint}`,
    );
  }

  const issued = extractCookiePairs(setCookies);
  const bodyCookie = pickStr(body, ['cookie']);
  const cookies = {
    ...DEVICE_IDENTITY,
    ...issued,
    ...(bodyCookie ? parseCookie(bodyCookie) : {}),
  };
  if (!cookies.MUSIC_U) {
    throw new MusicApiError('LOGIN_FAILED', '网易云登录响应缺少 MUSIC_U');
  }
  return { cookies, expiresAt: Date.now() + SESSION_TTL_MS };
}

/** 游客会话：不带任何账号 Cookie，用于账号登录被风控 / 失败时仍能拉取公开歌单、歌词与音频 */
function guestSession(): Session {
  return { cookies: { ...DEVICE_IDENTITY }, expiresAt: Date.now() + LOGIN_FAILURE_COOLDOWN_MS };
}

/** 登录失败是否处于冷却期（冷却期内不重复请求登录接口） */
function isLoginBlocked(): boolean {
  return loginFailure !== null && loginFailure.until > Date.now();
}

async function ensureSession(forceLogin = false): Promise<Session> {
  if (!forceLogin && session && session.expiresAt > Date.now() + 30_000) {
    return session;
  }
  if (!forceLogin && isLoginBlocked()) {
    // 冷却期内不重复请求登录接口，直接用游客态继续
    if (!session) session = guestSession();
    return session;
  }
  if (loginPromise) return loginPromise;

  const pending = (async () => {
    try {
      const next = await performLogin();
      loginFailure = null;
      return next;
    } catch (error) {
      if (error instanceof MusicApiError && error.code === 'LOGIN_FAILED') {
        // 登录失败（错误密码 / 网易风控等）：记下错误并进入冷却，回退游客态。
        // 歌单详情、歌词与部分免费音源游客态可用，避免海外 CI 或风控期间整条链路失败。
        loginFailure = { error, until: Date.now() + LOGIN_FAILURE_COOLDOWN_MS };
        logger.warn('[music] 网易云账号登录失败，已回退游客态', { message: error.message });
        return guestSession();
      }
      throw error;
    }
  })();
  loginPromise = pending;
  try {
    const next = await pending;
    session = next;
    return next;
  } finally {
    if (loginPromise === pending) loginPromise = null;
  }
}

function buildRequestCookies(current: Session): Record<string, string> {
  const cookies: Record<string, string> = { ...DEVICE_IDENTITY, ...current.cookies };
  if (nmtid) cookies.NMTID = nmtid;
  return cookies;
}

function mergeSetCookies(setCookies: string[]): void {
  if (!session || setCookies.length === 0) return;
  const issued = extractCookiePairs(setCookies);
  if (Object.keys(issued).length === 0) return;
  session = { ...session, cookies: { ...session.cookies, ...issued } };
}

/**
 * 调用网易云 eapi 接口。
 *  - code 301/302（未登录 / 登录失效）且配置了账号：清会话重新登录后重试一次；
 *  - 其余 code !== 200 视为业务失败。
 */
async function requestApi(
  path: string,
  data: Record<string, unknown>,
  retried = false,
): Promise<Record<string, unknown>> {
  const current = await ensureSession(retried);
  const { body, setCookies } = await eapiPost(path, data, buildRequestCookies(current));
  mergeSetCookies(setCookies);

  const code = pickNum(body, ['code']);
  if ((code === 301 || code === 302) && !retried && hasAccount() && !isLoginBlocked()) {
    session = null;
    return requestApi(path, data, true);
  }
  if (code === 301 || code === 302) {
    throw new MusicApiError(
      'LOGIN_REQUIRED',
      '需要登录网易云账号：请配置 NETEASE_USER / NETEASE_PASSWORD，或浏览器登录后复制 Cookie 配置 NETEASE_COOKIE（触发风控时推荐）',
    );
  }
  if (code !== undefined && code !== 200) {
    const msg = pickStr(body, ['msg', 'message']) ?? `上游返回错误码 ${code}`;
    throw new MusicApiError('UPSTREAM_FAILED', msg);
  }
  return body;
}

/* -------------------------------- 歌单曲目 -------------------------------- */

const coverUrl = (picUrl: string) =>
  picUrl.includes('?') ? picUrl : `${picUrl}?param=300y300`;

/** 从歌曲详情响应里提取曲目（/v3/song/detail 返回 songs 数组） */
function extractSongs(root: unknown): MusicTrack[] {
  const container = unwrap(root);
  if (!container) return [];

  const playlist = isPlainObject(container.playlist) ? container.playlist : undefined;
  const rawList = Array.isArray(container.songs)
    ? container.songs
    : playlist && Array.isArray(playlist.tracks)
      ? playlist.tracks
      : [];

  const tracks: MusicTrack[] = [];
  const seen = new Set<string>();

  for (const item of rawList) {
    if (!isPlainObject(item)) continue;
    const idNum = pickNum(item, ['id']);
    const id = idNum !== undefined ? String(idNum) : pickStr(item, ['id']);
    if (!id || seen.has(id)) continue;
    const title = pickStr(item, ['name', 'songName', 'title']);
    if (!title) continue;

    // 歌手：ar / artists / singers 是对象数组；兼容字符串字段
    let artist: string | undefined;
    const singerRaw = item.ar ?? item.artists ?? item.singers;
    if (Array.isArray(singerRaw)) {
      const names = singerRaw
        .map((entry) =>
          isPlainObject(entry) ? pickStr(entry, ['name', 'title']) : typeof entry === 'string' ? entry : undefined,
        )
        .filter((name): name is string => Boolean(name));
      artist = names.length ? names.join(' / ') : undefined;
    } else {
      artist = pickStr(item, ['artist', 'singerName']);
    }

    // 专辑：al / album 对象含 name 与 picUrl
    const albumObj = isPlainObject(item.al) ? item.al : isPlainObject(item.album) ? item.album : undefined;
    const album = albumObj ? pickStr(albumObj, ['name', 'title']) : pickStr(item, ['album']);
    const picUrl = albumObj ? pickStr(albumObj, ['picUrl', 'pic_url', 'cover']) : undefined;

    // 付费类型：fee === 1 为 VIP 曲，fee === 4 为购买专辑（同按会员处理）
    const feeNum = pickNum(item, ['fee']);
    const fee: 'vip' | 'free' = feeNum === 1 || feeNum === 4 ? 'vip' : 'free';

    tracks.push({
      id,
      title,
      fee,
      ...(artist ? { artist } : {}),
      ...(album ? { album } : {}),
      ...(picUrl ? { cover: coverUrl(picUrl) } : {}),
    });
    seen.add(id);
  }
  return tracks;
}

/** 拉取歌单曲目列表：先取歌单 trackIds，再分批取歌曲详情 */
export async function getPlaylistTracks(playlistId: string): Promise<MusicTrack[]> {
  if (!PLAYLIST_ID_RE.test(playlistId)) {
    throw new MusicApiError('BAD_REQUEST', '歌单 ID 无效');
  }

  const detail = await requestApi('v6/playlist/detail', { id: playlistId, n: 100000, s: 8 });
  const playlist = isPlainObject(detail.playlist) ? detail.playlist : undefined;
  if (!playlist) {
    throw new MusicApiError('EMPTY_PLAYLIST', '歌单为空或解析失败');
  }

  const trackIds = Array.isArray(playlist.trackIds) ? playlist.trackIds : [];
  const ids: string[] = [];
  for (const item of trackIds) {
    if (!isPlainObject(item)) continue;
    const idNum = pickNum(item, ['id']);
    if (idNum !== undefined) ids.push(String(idNum));
  }

  let tracks: MusicTrack[] = [];
  // 歌曲详情接口单次最多 500 个 id，分批拉取
  for (let offset = 0; offset < ids.length; offset += 500) {
    const chunk = ids.slice(offset, offset + 500);
    const c = JSON.stringify(chunk.map((id) => ({ id: Number(id) })));
    const songs = await requestApi('v3/song/detail', { c });
    tracks.push(...extractSongs(songs));
  }
  if (tracks.length === 0) {
    tracks = extractSongs(detail);
  }
  if (tracks.length === 0) {
    throw new MusicApiError('EMPTY_PLAYLIST', '歌单为空或解析失败');
  }
  return tracks;
}

/* -------------------------------- 播放链接 -------------------------------- */

const QUALITY_BR: Record<MusicQuality, number> = {
  standard: 128000,
  higher: 192000,
  exhigh: 320000,
  lossless: 999000,
  hires: 999000,
};

/** 音质由低到高：请求音质拿不到直链时按此顺序逐级降级重试 */
const QUALITY_ORDER: readonly MusicQuality[] = ['standard', 'higher', 'exhigh', 'lossless', 'hires'];

/** 从 /song/enhance/player/url/v1 或 /song/enhance/player/url 响应中取出目标歌曲的播放地址 */
function extractPlayUrl(root: unknown, id: string): string | undefined {
  const container = unwrap(root);
  const entries: unknown[] = [];
  for (const source of [root, container]) {
    if (Array.isArray(source)) {
      entries.push(...source);
    } else if (isPlainObject(source) && Array.isArray(source.data)) {
      entries.push(...source.data);
    }
  }

  let fallback: string | undefined;
  for (const entry of entries) {
    if (!isPlainObject(entry)) continue;
    const url = pickStr(entry, ['url']);
    if (!url) continue;
    const entryId = pickStr(entry, ['id']) ?? (typeof entry.id === 'number' ? String(entry.id) : undefined);
    if (entryId === id) return url;
    fallback ??= url;
  }
  return fallback;
}

/** 风控错误（如 -460 检测到您的网络环境存在风险）：可换随机国内 IP 重试 */
function isRiskError(error: unknown): boolean {
  return error instanceof MusicApiError && /风险|risk|cheating|-460/i.test(error.message);
}

function normalizePlayUrl(url: string): string {
  return url.startsWith('http://') ? `https://${url.slice(7)}` : url;
}

/** 请求指定音质的播放直链：先 v1 再 legacy；遇风控错误换 IP 重试一次 */
async function fetchPlayUrlAtQuality(
  id: string,
  level: MusicQuality,
  retriedRisk = false,
): Promise<string | undefined> {
  try {
    const v1 = await requestApi('song/enhance/player/url/v1', {
      ids: `[${id}]`,
      level,
      encodeType: 'flac',
    });
    const url = extractPlayUrl(v1, id);
    if (url) return url;
  } catch (error) {
    if (error instanceof MusicApiError && (error.code === 'LOGIN_FAILED' || error.code === 'LOGIN_REQUIRED')) {
      throw error;
    }
    if (isRiskError(error) && !retriedRisk) {
      refreshRealIp();
      return fetchPlayUrlAtQuality(id, level, true);
    }
    // 其余上游错误忽略，继续尝试 legacy 与更低音质
  }

  try {
    const legacy = await requestApi('song/enhance/player/url', {
      ids: JSON.stringify([id]),
      br: QUALITY_BR[level] ?? 128000,
    });
    return extractPlayUrl(legacy, id);
  } catch (error) {
    if (error instanceof MusicApiError && (error.code === 'LOGIN_FAILED' || error.code === 'LOGIN_REQUIRED')) {
      throw error;
    }
    if (isRiskError(error) && !retriedRisk) {
      refreshRealIp();
      return fetchPlayUrlAtQuality(id, level, true);
    }
    return undefined;
  }
}

/**
 * 公开外链兜底：music.163.com/song/media/outer/url 会 302 到音频 CDN
 * （免费曲可用；不可用曲会 302 到 /404）。仅在前面接口都拿不到直链时尝试。
 */
async function resolveOuterUrl(id: string): Promise<string | undefined> {
  const outer = `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(id)}.mp3`;
  try {
    const res = await fetch(outer, {
      redirect: 'manual',
      cache: 'no-store',
      headers: { 'user-agent': EAPI_UA, ...realIpHeaders() },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    try {
      await res.body?.cancel();
    } catch {
      /* 忽略响应体取消失败 */
    }
    const location = res.headers.get('location') ?? '';
    if (location && /^https?:\/\//i.test(location) && !/\/404(?:$|[?#])/.test(location)) {
      return outer;
    }
  } catch {
    /* 外链兜底失败按无直链处理 */
  }
  return undefined;
}

/**
 * 解析单首歌曲的播放直链：
 *  1. 从请求音质开始逐级降级（如 exhigh → higher → standard），每级先 v1 再 legacy；
 *  2. 遇到风控错误（-460 等）换一个随机国内 IP 重试一次；
 *  3. 仍无直链时尝试公开外链兜底；
 *  4. 全部失败时抛 NO_PLAY_URL（VIP / 版权受限 / 下架）。
 */
export async function getPlayUrl(id: string, quality: MusicQuality = 'exhigh'): Promise<string> {
  if (!MUSIC_ID_RE.test(id)) {
    throw new MusicApiError('BAD_REQUEST', '歌曲 ID 无效');
  }

  const startIndex = Math.max(0, QUALITY_ORDER.indexOf(quality));
  for (let index = startIndex; index >= 0; index -= 1) {
    const level = QUALITY_ORDER[index];
    if (!level) continue;
    const url = await fetchPlayUrlAtQuality(id, level);
    if (url) return normalizePlayUrl(url);
  }

  const outer = await resolveOuterUrl(id);
  if (outer) return outer;

  throw new MusicApiError('NO_PLAY_URL', '暂无播放链接');
}

/* --------------------------------- 歌词 --------------------------------- */

/** 拉取 LRC 歌词；无歌词返回空串 */
export async function getLyric(id: string): Promise<string> {
  if (!MUSIC_ID_RE.test(id)) {
    throw new MusicApiError('BAD_REQUEST', '歌曲 ID 无效');
  }
  const data = await requestApi('song/lyric', {
    id,
    tv: -1,
    lv: -1,
    rv: -1,
    kv: -1,
    _nmclfl: 1,
  });
  const lrc = isPlainObject(data.lrc) ? data.lrc : null;
  return (lrc ? pickStr(lrc, ['lyric']) : undefined) ?? pickStr(data, ['lyric']) ?? '';
}

