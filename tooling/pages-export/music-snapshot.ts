/**
 * GitHub Actions 定时快照：歌单 + 播放直链 + 歌词。
 *
 * 项目内直连网易云音乐（eapi），无需部署外部 API 服务。运行前配置服务端环境变量：
 *  - NETEASE_USER     = 网易云账号（手机号或邮箱）
 *  - NETEASE_PASSWORD = 账号密码
 *  - NETEASE_COOKIE   = 可选，登录 Cookie（浏览器登录后复制；密码登录被风控时使用）
 *  - NETEASE_REAL_IP  = 可选，显式指定国内 IP（ENABLE_RANDOM_CN_IP 默认 true，会自动随机生成）
 *  - ENABLE_GENERAL_UNBLOCK（默认 true）/ ENABLE_FLAC（默认 true）/ SELECT_MAX_BR（默认 true）/
 *    FOLLOW_SOURCE_ORDER（默认 true）：解灰与音质开关，见 README
 *
 * 运行方式：bun tooling/pages-export/music-snapshot.ts（见 music-snapshot.yml，cron 每 6 小时）。
 *
 * 快照范围（Pages 前端 music-data/ 同源读取）：
 *  - playlist.json  歌单曲目列表；
 *  - play-urls.json 播放直链（有时效，按 id 映射）；
 *  - lyrics.json    歌词（按 id 映射 LRC 原文）。
 *
 * 凭据安全：账号密码 / Cookie 只在构建期内存中使用，绝不写入任何产物。
 * 风险控制：逐首间隔 300ms。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { SITE_MUSIC } from '../../src/config/site/music';
import {
  getLyric,
  getPlayUrl,
  getPlaylistTracks,
  MusicApiError,
} from '../../src/features/music/server/netease-api';

const OUT_DIR = path.resolve(import.meta.dirname, '../../public/music-data');
const REQUEST_DELAY_MS = 300;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function writeJson(fileName: string, data: unknown): Promise<void> {
  const file = path.join(OUT_DIR, fileName);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data), 'utf8');
  console.log(`[music-snapshot] 写入 ${fileName}`);
}

/**
 * 读取现有 JSON 映射作为 baseline。本次解析失败的条目（VIP / 下架 / 上游临时异常）
 * 保留旧值，避免一次失败把仍可用的直链或歌词冲掉。
 */
async function loadExistingMap(fileName: string): Promise<Record<string, string>> {
  try {
    const raw = await readFile(path.join(OUT_DIR, fileName), 'utf8');
    const data = JSON.parse(raw) as unknown;
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const out: Record<string, string> = {};
      for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
        if (typeof value === 'string' && value) out[key] = value;
      }
      return out;
    }
  } catch {
    /* 首次生成或文件损坏，从空对象开始 */
  }
  return {};
}

async function main(): Promise<void> {
  const hasAccount = Boolean(process.env.NETEASE_USER?.trim() && process.env.NETEASE_PASSWORD?.trim());
  if (!hasAccount && !process.env.NETEASE_COOKIE?.trim()) {
    console.log('[music-snapshot] 未配置 NETEASE_COOKIE（或 NETEASE_USER / NETEASE_PASSWORD），跳过快照');
    return;
  }
  if (!SITE_MUSIC.enabled || !SITE_MUSIC.playlistId) {
    console.log('[music-snapshot] 音乐功能未启用，跳过');
    return;
  }

  // 歌单：核心数据，失败直接抛出（CI 重跑即可）
  const tracks = await getPlaylistTracks(SITE_MUSIC.playlistId);
  await writeJson('playlist.json', tracks);
  console.log(`[music-snapshot] 歌单 ${tracks.length} 首（免费 ${
    tracks.filter((track) => track.fee !== 'vip').length
  } / VIP ${tracks.filter((track) => track.fee === 'vip').length}）`);

  // 播放直链与歌词：全量快照，以旧文件为 baseline 合并
  const urls = { ...(await loadExistingMap('play-urls.json')) };
  const lyrics = { ...(await loadExistingMap('lyrics.json')) };
  let failed = 0;
  for (const [index, track] of tracks.entries()) {
    try {
      const url = await getPlayUrl(track.id, SITE_MUSIC.quality);
      if (url) urls[track.id] = url;
      else failed += 1;
    } catch (error) {
      failed += 1;
      console.warn(`[music-snapshot] ${track.id} 播放直链解析失败`, error);
    }
    if (!lyrics[track.id]) {
      try {
        const lyric = await getLyric(track.id);
        if (lyric) lyrics[track.id] = lyric;
      } catch (error) {
        console.warn(`[music-snapshot] ${track.id} 歌词拉取失败`, error);
      }
    }
    if ((index + 1) % 50 === 0) {
      console.log(`[music-snapshot] 进度 ${index + 1}/${tracks.length}`);
    }
    await sleep(REQUEST_DELAY_MS);
  }
  await writeJson('play-urls.json', urls);
  await writeJson('lyrics.json', lyrics);
  console.log(`[music-snapshot] 直链：成功 ${Object.keys(urls).length} / 失败 ${failed}`);
  console.log(`[music-snapshot] 歌词：共 ${Object.keys(lyrics).length} 首`);
}

main().catch((error) => {
  console.error('[music-snapshot] 快照失败', error);
  if (
    error instanceof MusicApiError &&
    (error.code === 'LOGIN_FAILED' || error.code === 'LOGIN_REQUIRED')
  ) {
    console.error(
      '[music-snapshot] 提示：云端 CI（海外 IP）密码登录易被网易风控；' +
        '请在 music-snapshot environment Secrets/Variables 配置 NETEASE_COOKIE（浏览器登录后复制），' +
        '或配置 NETEASE_REAL_IP 指定国内 IP。',
    );
  }
  process.exit(1);
});
