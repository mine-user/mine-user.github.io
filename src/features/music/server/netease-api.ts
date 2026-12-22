/**
 * 网易云音乐服务端客户端（项目内直连 music.163.com，无需部署外部 API 服务）。
 *
 * 鉴权：用网易云账号（NETEASE_USER + NETEASE_PASSWORD，手机号或邮箱）通过 weapi 接口登录，
 * 拿到 Cookie（MUSIC_U / __csrf 等）后在进程内缓存；后续接口请求自动带 Cookie，
 * 遇到未登录错误自动重新登录一次。也可直接配置 NETEASE_COOKIE 跳过登录。
 *
 * 加密：请求参数用 weapi（AES-128-CBC 两次 + 无填充 RSA），实现见 ./netease-crypto.ts。
 * 只在服务端调用：浏览器受页面 CSP `connect-src 'self'` 限制，只请求同源 `/api/music/*`；
 * 拿到的音频直链再交给浏览器直连网易云 CDN（media-src 允许 https:）。
 */
import { envStr } from '@/config/env';
import type { MusicQuality, MusicTrack } from '@/config/site/music';

import { md5Hex, weapiEncrypt } from './netease-crypto';

/** 歌曲 ID 格式校验：纯数字 */
export const MUSIC_ID_RE = /^\d{1,20}$/;
/** 歌单 ID 格式校验：纯数字 */
export const PLAYLIST_ID_RE = /^\d{1,20}$/;

const MUSIC_DOMAIN = 'https://music.163.com';
/** 桌面浏览器 UA */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
/** 网易接口要求的基础 Cookie 字段（缺少时补齐） */
const DEFAULT_COOKIE: Record<string, string> = { os: 'pc', appver: '2.9.7' };
/** 登录态缓存时长（真正失效由接口 301/302 触发重新登录） */
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;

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

function serializeCookie(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([key, value]) => `${key}=${value}`)
    .join('; ');
}

function withDefaultCookies(cookie: string): string {
  const map = parseCookie(cookie);
  for (const [key, value] of Object.entries(DEFAULT_COOKIE)) {
    if (!map[key]) map[key] = value;
  }
  return serializeCookie(map);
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

interface Session {
  cookie: string;
  csrf: string;
  expiresAt: number;
}

let session: Session | null = null;
let loginPromise: Promise<Session> | null = null;

/** 是否配置了可用于自动登录的账号 */
function hasAccount(): boolean {
  return Boolean(envStr('NETEASE_USER') && envStr('NETEASE_PASSWORD'));
}

interface RawResponse {
  body: Record<string, unknown>;
  setCookies: string[];
}

/** 发送一次 weapi 表单请求（POST /weapi/<path>） */
async function weapiPost(
  path: string,
  data: Record<string, unknown>,
  cookie: string,
): Promise<RawResponse> {
  const payload = { ...data, csrf_token: parseCookie(cookie).__csrf ?? '' };
  const { params, encSecKey } = weapiEncrypt(payload);
  const form = new URLSearchParams({ params, encSecKey }).toString();

  let res: Response;
  try {
    res = await fetch(`${MUSIC_DOMAIN}/weapi/${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        referer: `${MUSIC_DOMAIN}/`,
        'user-agent': UA,
        cookie,
        accept: 'application/json, text/plain, */*',
      },
      body: form,
      cache: 'no-store',
    });
  } catch {
    throw new MusicApiError('UPSTREAM_FAILED', '网易云音乐服务不可达');
  }
  if (!res.ok) {
    throw new MusicApiError('UPSTREAM_FAILED', `上游请求失败：${res.status}`);
  }

  let parsed: unknown;
  try {
    parsed = (await res.json()) as unknown;
  } catch {
    throw new MusicApiError('UPSTREAM_FAILED', '上游响应不是合法 JSON');
  }
  return {
    body: isPlainObject(parsed) ? parsed : {},
    setCookies: getSetCookies(res),
  };
}

async function performLogin(): Promise<Session> {
  // 1) 直接指定 Cookie：跳过账号登录（适合扫码登录后复制 MUSIC_U）
  const staticCookie = envStr('NETEASE_COOKIE');
  if (staticCookie) {
    return {
      cookie: staticCookie,
      csrf: parseCookie(staticCookie).__csrf ?? '',
      expiresAt: Date.now() + SESSION_TTL_MS,
    };
  }

  // 2) 未配置账号：游客态，公开接口仍可尝试，需要登录时再报错提示
  const user = envStr('NETEASE_USER');
  const password = envStr('NETEASE_PASSWORD');
  if (!user || !password) {
    return { cookie: '', csrf: '', expiresAt: Date.now() + SESSION_TTL_MS };
  }

  // 3) 账号密码登录：邮箱走 /w/login，手机号走 /w/login/cellphone
  const isEmail = user.includes('@');
  const data = isEmail
    ? {
        type: '0',
        https: 'true',
        username: user,
        password: md5Hex(password),
        rememberLogin: 'true',
      }
    : {
        type: '1',
        https: 'true',
        phone: user,
        countrycode: envStr('NETEASE_COUNTRY_CODE') || '86',
        password: md5Hex(password),
        remember: 'true',
        secureCaptcha: '',
      };

  const { body, setCookies } = await weapiPost(
    isEmail ? 'w/login' : 'w/login/cellphone',
    data,
    withDefaultCookies(''),
  );
  const code = pickNum(body, ['code']);
  if (code !== 200) {
    const msg = pickStr(body, ['msg', 'message']) ?? `登录失败（code ${code ?? 'unknown'}）`;
    throw new MusicApiError('LOGIN_FAILED', `网易云账号登录失败：${msg}`);
  }

  const cookieMap = extractCookiePairs(setCookies);
  const bodyCookie = pickStr(body, ['cookie']);
  if (bodyCookie) Object.assign(cookieMap, parseCookie(bodyCookie));
  if (!cookieMap.MUSIC_U) {
    throw new MusicApiError('LOGIN_FAILED', '网易云登录响应缺少 MUSIC_U');
  }
  return {
    cookie: serializeCookie(cookieMap),
    csrf: cookieMap.__csrf ?? '',
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
}

async function ensureSession(forceLogin = false): Promise<Session> {
  if (!forceLogin && session && session.expiresAt > Date.now() + 30_000) {
    return session;
  }
  if (loginPromise) return loginPromise;

  const pending = performLogin();
  loginPromise = pending;
  try {
    const next = await pending;
    session = next;
    return next;
  } finally {
    if (loginPromise === pending) loginPromise = null;
  }
}

function mergeSetCookies(setCookies: string[]): void {
  if (!session || setCookies.length === 0) return;
  const map = parseCookie(session.cookie);
  Object.assign(map, extractCookiePairs(setCookies));
  session = {
    ...session,
    cookie: serializeCookie(map),
    csrf: map.__csrf ?? session.csrf,
  };
}

/**
 * 调用网易云 weapi 接口。
 *  - code 301/302（未登录 / 登录失效）且配置了账号：清会话重新登录后重试一次；
 *  - 其余 code !== 200 视为业务失败。
 */
async function requestApi(
  path: string,
  data: Record<string, unknown>,
  retried = false,
): Promise<Record<string, unknown>> {
  const current = await ensureSession(retried);
  const { body, setCookies } = await weapiPost(path, data, withDefaultCookies(current.cookie));
  mergeSetCookies(setCookies);

  const code = pickNum(body, ['code']);
  if ((code === 301 || code === 302) && !retried && hasAccount()) {
    session = null;
    return requestApi(path, data, true);
  }
  if (code === 301 || code === 302) {
    throw new MusicApiError(
      'LOGIN_REQUIRED',
      '需要登录网易云账号：请配置 NETEASE_USER / NETEASE_PASSWORD 或 NETEASE_COOKIE',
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

  const detail = await requestApi('/v6/playlist/detail', { id: playlistId, n: 100000, s: 8 });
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
    const songs = await requestApi('/v3/song/detail', { c });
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

/** 解析单首歌曲的播放直链。无可用链接（VIP / 版权受限 / 下架）时抛 NO_PLAY_URL。 */
export async function getPlayUrl(id: string, quality: MusicQuality = 'exhigh'): Promise<string> {
  if (!MUSIC_ID_RE.test(id)) {
    throw new MusicApiError('BAD_REQUEST', '歌曲 ID 无效');
  }

  let url: string | undefined;
  try {
    const v1 = await requestApi('/song/enhance/player/url/v1', {
      ids: `[${id}]`,
      level: quality,
      encodeType: 'flac',
    });
    url = extractPlayUrl(v1, id);
  } catch (error) {
    if (error instanceof MusicApiError && (error.code === 'LOGIN_FAILED' || error.code === 'LOGIN_REQUIRED')) {
      throw error;
    }
  }
  if (!url) {
    const legacy = await requestApi('/song/enhance/player/url', {
      ids: JSON.stringify([id]),
      br: QUALITY_BR[quality] ?? 128000,
    });
    url = extractPlayUrl(legacy, id);
  }
  if (!url) {
    throw new MusicApiError('NO_PLAY_URL', '暂无播放链接');
  }
  return url.startsWith('http://') ? `https://${url.slice(7)}` : url;
}

/* --------------------------------- 歌词 --------------------------------- */

/** 拉取 LRC 歌词；无歌词返回空串 */
export async function getLyric(id: string): Promise<string> {
  if (!MUSIC_ID_RE.test(id)) {
    throw new MusicApiError('BAD_REQUEST', '歌曲 ID 无效');
  }
  const data = await requestApi('/song/lyric', {
    id,
    tv: -1,
    lv: -1,
    rv: -1,
    kv: -1,
    _nmclfl: 1,
  });
  const lrc = isPlainObject(data.lrc) ? data.lrc : undefined;
  return (lrc ? pickStr(lrc, ['lyric']) : undefined) ?? pickStr(data, ['lyric']) ?? '';
}
