/**
 * Jamendo 合法流媒体快照生成脚本。
 *
 * 用法：
 *   JAMENDO_CLIENT_ID=xxx bun run tooling/music/fetch-jamendo.ts \
 *     --output music-source/jamendo-playlist.json \
 *     --limit 100
 *
 * 脚本只访问 Jamendo 官方 API，不下载音频文件，也不保存 Client ID。
 * 输出曲目保留 Jamendo 详情页、作者和许可链接，供播放器署名与跳转。
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

const API_URL = 'https://api.jamendo.com/v3.0/tracks/';
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 200;

interface JamendoHeaders {
  status?: string;
  code?: number;
  error_message?: string;
  results_count?: number;
}

interface JamendoTrackResponse {
  id?: string | number;
  name?: string;
  artist_name?: string;
  album_name?: string;
  audio?: string;
  image?: string;
  album_image?: string;
  shareurl?: string;
  license_ccurl?: string;
  license_name?: string;
  duration?: number | string;
}

interface JamendoResponse {
  headers?: JamendoHeaders;
  results?: JamendoTrackResponse[];
}

interface MusicTrack {
  id: string;
  title: string;
  artist?: string;
  album?: string;
  audio?: string;
  cover?: string;
  pageUrl?: string;
  licenseUrl?: string;
  licenseName?: string;
  duration?: number;
  source: 'jamendo';
}

interface Snapshot {
  schemaVersion: 1;
  source: 'jamendo';
  generatedAt: string;
  query: {
    limit: number;
    tags: string;
    lang: string;
    order: string;
  };
  tracks: MusicTrack[];
}

interface CliArgs {
  output: string;
  limit: number;
  tags: string;
  lang: string;
  order: string;
}

function parseArgs(argv: readonly string[]): CliArgs {
  const getValue = (flag: string, fallback: string): string => {
    const index = argv.indexOf(flag);
    if (index < 0 || index + 1 >= argv.length) return fallback;
    return argv[index + 1]?.trim() || fallback;
  };

  const limitValue = Number.parseInt(getValue('--limit', String(DEFAULT_LIMIT)), 10);
  const limit = Number.isFinite(limitValue)
    ? Math.min(MAX_LIMIT, Math.max(1, limitValue))
    : DEFAULT_LIMIT;

  return {
    output: getValue('--output', 'music-source/jamendo-playlist.json'),
    limit,
    tags: getValue('--tags', ''),
    lang: getValue('--lang', ''),
    order: getValue('--order', 'popularity_total'),
  };
}

function normalizeText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.replace(/\s+/g, ' ').trim();
  return normalized || undefined;
}

function normalizeLicenseName(licenseUrl: string, explicit?: string): string {
  const named = normalizeText(explicit);
  if (named) return named;

  try {
    const url = new URL(licenseUrl);
    const segments = url.pathname.split('/').filter(Boolean);
    const licenseIndex = segments.indexOf('licenses');
    if (licenseIndex >= 0) {
      const code = segments[licenseIndex + 1]?.toUpperCase().replace(/-/g, ' ');
      const version = segments[licenseIndex + 2];
      return [code, version].filter(Boolean).join(' ') || 'Creative Commons';
    }
  } catch {
    // 非标准许可 URL 不影响曲目生成，使用通用署名。
  }

  return 'Jamendo 许可';
}

function normalizeTrack(raw: JamendoTrackResponse): MusicTrack | null {
  const id = normalizeText(raw.id != null ? String(raw.id) : undefined);
  const title = normalizeText(raw.name);
  const audio = normalizeText(raw.audio);
  const pageUrl = normalizeText(raw.shareurl);
  const licenseUrl = normalizeText(raw.license_ccurl);

  if (!id || !title || !audio || !pageUrl || !licenseUrl) return null;

  const durationValue = Number(raw.duration);
  const track: MusicTrack = {
    id: `jamendo-${id}`,
    title,
    audio,
    pageUrl,
    licenseUrl,
    licenseName: normalizeLicenseName(licenseUrl, raw.license_name),
    source: 'jamendo',
  };

  const artist = normalizeText(raw.artist_name);
  const album = normalizeText(raw.album_name);
  const cover = normalizeText(raw.image) ?? normalizeText(raw.album_image);

  if (artist) track.artist = artist;
  if (album) track.album = album;
  if (cover) track.cover = cover;
  if (Number.isFinite(durationValue) && durationValue > 0) {
    track.duration = Math.round(durationValue);
  }

  return track;
}

async function fetchTracks(args: CliArgs, clientId: string): Promise<MusicTrack[]> {
  const params = new URLSearchParams({
    client_id: clientId,
    format: 'json',
    limit: String(args.limit),
    order: args.order,
    groupby: 'artist_id',
    audioformat: 'mp32',
    imagesize: '300',
    include: 'licenses',
  });

  if (args.tags) params.set('tags', args.tags);
  if (args.lang) params.set('lang', args.lang);

  const response = await fetch(`${API_URL}?${params.toString()}`, {
    headers: { Accept: 'application/json' },
  });

  let payload: JamendoResponse | null = null;
  try {
    payload = (await response.json()) as JamendoResponse;
  } catch {
    // 非 JSON 错误响应由下方 HTTP 状态统一暴露。
  }

  if (!response.ok) {
    throw new Error(`Jamendo API HTTP ${response.status}`);
  }

  const header = payload?.headers;
  if (header?.status === 'failed') {
    throw new Error(header.error_message || `Jamendo API error code ${header.code ?? 'unknown'}`);
  }

  const results = Array.isArray(payload?.results) ? payload.results : [];
  const tracks = results
    .map(normalizeTrack)
    .filter((track): track is MusicTrack => track !== null);

  if (tracks.length === 0) {
    throw new Error('Jamendo API 未返回可播放且带许可信息的曲目');
  }

  return tracks;
}

async function writeSnapshot(outputPath: string, snapshot: Snapshot): Promise<void> {
  const absolutePath = path.resolve(process.cwd(), outputPath);
  await writeFile(absolutePath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const clientId = process.env.JAMENDO_CLIENT_ID?.trim();

  if (!clientId) {
    throw new Error('缺少 JAMENDO_CLIENT_ID；请在 GitHub Actions Variables/Secrets 或本地环境中配置');
  }

  const tracks = await fetchTracks(args, clientId);
  const snapshot: Snapshot = {
    schemaVersion: 1,
    source: 'jamendo',
    generatedAt: new Date().toISOString(),
    query: {
      limit: args.limit,
      tags: args.tags,
      lang: args.lang,
      order: args.order,
    },
    tracks,
  };

  await writeSnapshot(args.output, snapshot);
  console.log(`[jamendo] 已写入 ${args.output}：${tracks.length} 首授权曲目`);
}

main().catch((error: unknown) => {
  console.error('[jamendo] 快照生成失败', error);
  process.exit(1);
});
