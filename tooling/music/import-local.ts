/**
 * 本地音乐导入 / 清单生成脚本。
 *
 * 用法：
 *   bun tooling/music/import-local.ts                # 导入 music-source/ 并生成清单
 *   bun tooling/music/import-local.ts --from <dir>   # 从指定目录导入
 *   bun tooling/music/import-local.ts --scan         # 只扫描 public/music/ 重新生成清单
 *
 * 只允许导入你拥有版权或已获授权再分发的音频文件；脚本不做任何网络请求。
 *
 * music-source/ 约定（每首歌一个子文件夹，文件夹名为曲目 ID）：
 *   music-source/<id>/<任意音频名>.mp3 / .m4a / .aac / .ogg / .wav / .flac  音频（必需）
 *   music-source/<id>/<id>.lrc | lyrics.lrc | 任意 .lrc                     歌词（可选）
 *   music-source/<id>/<id>.jpg | cover.jpg | 任意图片                       封面（可选）
 *   music-source/<id>/<id>.json | meta.json                                 元数据（可选：{ "title", "artist", "album" }）
 *
 * QQ 快照的歌词/元数据由 Actions 生成在 music-source/qq/<qq-track-id>/：
 *   music-source/qq/<qq-track-id>/lyrics.lrc
 *   music-source/qq/<qq-track-id>/meta.json
 *
 * 产物（public/music/）：
 *   playlist.json  本地曲目清单（MusicTrack[]，路径相对 /music/）
 *   lyrics.json    歌词映射（id -> LRC 文本，包含本地与 QQ 曲目）
 *   qq-playlist.json     从 music-source/qq-playlist.json 同步的 QQ 静态快照
 *   jamendo-playlist.json 从 music-source/jamendo-playlist.json 同步的 Jamendo 快照
 *   audio/ covers/ lyrics/  复制后的资源文件
 */
import { access, copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SOURCE_DIR = path.resolve(ROOT, 'music-source');
const OUT_DIR = path.resolve(ROOT, 'public/music');
const AUDIO_DIR = path.join(OUT_DIR, 'audio');
const COVER_DIR = path.join(OUT_DIR, 'covers');
const LYRIC_DIR = path.join(OUT_DIR, 'lyrics');
const QQ_PLAYLIST_FILE = 'qq-playlist.json';
const JAMENDO_PLAYLIST_FILE = 'jamendo-playlist.json';
const QQ_SOURCE_DIRNAME = 'qq';
const QQ_SOURCE_DIR = path.join(SOURCE_DIR, QQ_SOURCE_DIRNAME);

const AUDIO_EXTS: readonly string[] = ['.mp3', '.m4a', '.aac', '.ogg', '.wav', '.flac'];
const IMAGE_EXTS: readonly string[] = ['.jpg', '.jpeg', '.png', '.webp'];

interface TrackMeta {
  title?: string;
  artist?: string;
  album?: string;
}

interface MusicTrack {
  id: string;
  title: string;
  artist?: string;
  album?: string;
  audio: string;
  cover?: string;
}

function extname(file: string): string {
  const base = path.basename(file);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '';
}

function stem(file: string): string {
  const ext = extname(file);
  return ext ? path.basename(file).slice(0, -ext.length) : path.basename(file);
}

function toId(name: string): string {
  return name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function ensureDirs(): Promise<void> {
  await Promise.all([AUDIO_DIR, COVER_DIR, LYRIC_DIR].map((dir) => mkdir(dir, { recursive: true })));
}

/** 第三方音源快照由 Actions 生成在 music-source/，构建时复制到静态产物目录。 */
async function syncSnapshot(filename: string, label: string): Promise<void> {
  const source = path.join(SOURCE_DIR, filename);
  if (!(await exists(source))) return;

  await ensureDirs();
  await copyFile(source, path.join(OUT_DIR, filename));
  console.log(`[music-import] 已同步 ${label} 快照：${filename}`);
}

async function syncQqPlaylist(): Promise<void> {
  await syncSnapshot(QQ_PLAYLIST_FILE, 'QQ');
}

async function syncJamendoPlaylist(): Promise<void> {
  await syncSnapshot(JAMENDO_PLAYLIST_FILE, 'Jamendo');
}

/**
 * QQ 曲目没有本地音频文件，Actions 只把歌词、封面和元数据按曲目目录落盘。
 * 这里复制歌词/封面，使 QQ 曲目与本地曲目共用 public/music/lyrics 和 covers 目录。
 */
async function importQqAssets(): Promise<{ lyrics: number; covers: number }> {
  if (!(await exists(QQ_SOURCE_DIR))) return { lyrics: 0, covers: 0 };

  await ensureDirs();
  const entries = await readdir(QQ_SOURCE_DIR, { withFileTypes: true });
  const songDirs = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'zh-CN'));

  let lyrics = 0;
  let covers = 0;

  for (const id of songDirs) {
    const songDir = path.join(QQ_SOURCE_DIR, id);
    const files = (await readdir(songDir, { withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);

    const lyricFile = pickSongFile(files, id, ['.lrc'], ['lyrics']);
    if (lyricFile) {
      await copyFile(path.join(songDir, lyricFile), path.join(LYRIC_DIR, `${id}.lrc`));
      lyrics += 1;
    }

    const coverFile = pickSongFile(files, id, IMAGE_EXTS, ['cover']);
    if (coverFile) {
      await copyFile(path.join(songDir, coverFile), path.join(COVER_DIR, `${id}${extname(coverFile)}`));
      covers += 1;
    }
  }

  if (lyrics > 0 || covers > 0) {
    console.log(
      `[music-import] 已同步 QQ 素材：${lyrics} 份歌词，${covers} 张封面`,
    );
  }
  return { lyrics, covers };
}

function findExt(files: readonly string[], name: string, exts: readonly string[]): string | undefined {
  for (const ext of exts) {
    const hit = files.find((file) => stem(file) === name && extname(file) === ext);
    if (hit) return hit;
  }
  return undefined;
}

/**
 * 从歌曲文件夹中挑选指定类型的文件：优先 `<id>.<ext>`，其次固定名（audio / cover / lyrics / meta），
 * 最后回退到该类型下的第一个文件。
 */
function pickSongFile(
  files: readonly string[],
  id: string,
  exts: readonly string[],
  preferredStems: readonly string[] = [],
): string | undefined {
  const candidates = files
    .filter((file) => exts.includes(extname(file)))
    .sort((a, b) => a.localeCompare(b, 'zh-CN'));
  if (candidates.length === 0) return undefined;

  for (const wanted of [id, ...preferredStems]) {
    for (const ext of exts) {
      const hit = candidates.find((file) => stem(file) === wanted && extname(file) === ext);
      if (hit) return hit;
    }
  }
  return candidates[0];
}

async function importFrom(sourceDir: string): Promise<void> {
  const entries = await readdir(sourceDir, { withFileTypes: true });
  const songDirs = entries
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !(sourceDir === SOURCE_DIR && entry.name === QQ_SOURCE_DIRNAME),
    )
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'zh-CN'));

  if (songDirs.length === 0) {
    console.log(`[music-import] ${sourceDir} 下没有歌曲子文件夹，改为仅扫描 public/music 重新生成清单`);
    return;
  }

  await ensureDirs();
  const usedIds = new Set<string>();
  let copied = 0;

  for (const dirName of songDirs) {
    const songDir = path.join(sourceDir, dirName);
    const files = (await readdir(songDir, { withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);

    const audioFile = pickSongFile(files, toId(dirName), AUDIO_EXTS, ['audio']);
    if (!audioFile) {
      console.warn(`[music-import] 跳过 ${dirName}：文件夹内没有音频文件`);
      continue;
    }

    let id = toId(dirName) || 'track';
    if (usedIds.has(id)) {
      let suffix = 2;
      while (usedIds.has(`${id}-${suffix}`)) suffix += 1;
      id = `${id}-${suffix}`;
    }
    usedIds.add(id);

    await copyFile(path.join(songDir, audioFile), path.join(AUDIO_DIR, `${id}${extname(audioFile)}`));
    copied += 1;

    const coverFile = pickSongFile(files, id, IMAGE_EXTS, ['cover']);
    if (coverFile) {
      await copyFile(path.join(songDir, coverFile), path.join(COVER_DIR, `${id}${extname(coverFile)}`));
    }

    const lyricFile = pickSongFile(files, id, ['.lrc'], ['lyrics']);
    if (lyricFile) {
      await copyFile(path.join(songDir, lyricFile), path.join(LYRIC_DIR, `${id}.lrc`));
    }

    const metaFile = pickSongFile(files, id, ['.json'], ['meta']);
    if (metaFile) {
      await copyFile(path.join(songDir, metaFile), path.join(AUDIO_DIR, `${id}.json`));
    }
  }

  if (copied === 0) {
    console.log('[music-import] 歌曲文件夹内没有可导入的音频，仅扫描 public/music 重新生成清单');
    return;
  }
  console.log(`[music-import] 已从 ${songDirs.length} 个歌曲文件夹导入 ${copied} 首曲目到 public/music/`);
}

async function readMeta(metaFile: string): Promise<TrackMeta> {
  try {
    const raw = await readFile(metaFile, 'utf8');
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== 'object') return {};
    const meta = data as Record<string, unknown>;
    const pick = (key: string): string | undefined => {
      const value = meta[key];
      return typeof value === 'string' && value.trim() ? value.trim() : undefined;
    };
    return { title: pick('title'), artist: pick('artist'), album: pick('album') };
  } catch {
    return {};
  }
}

async function rebuildManifest(): Promise<void> {
  await ensureDirs();

  const audioEntries = await readdir(AUDIO_DIR, { withFileTypes: true });
  const audioFiles = audioEntries
    .filter((entry) => entry.isFile() && AUDIO_EXTS.includes(extname(entry.name)))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'zh-CN'));

  const coverEntries = await readdir(COVER_DIR, { withFileTypes: true });
  const coverFiles = coverEntries.filter((entry) => entry.isFile()).map((entry) => entry.name);

  const lyricEntries = await readdir(LYRIC_DIR, { withFileTypes: true });
  const lyricFiles = lyricEntries
    .filter((entry) => entry.isFile() && extname(entry.name) === '.lrc')
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'zh-CN'));

  const tracks: MusicTrack[] = [];
  const seenIds = new Set<string>();
  for (const audioFile of audioFiles) {
    const id = stem(audioFile);
    if (seenIds.has(id)) {
      console.warn(`[music-import] 跳过重复 ID 的音频文件：${audioFile}`);
      continue;
    }
    seenIds.add(id);

    const meta = await readMeta(path.join(AUDIO_DIR, `${id}.json`));
    const coverFile = findExt(coverFiles, id, IMAGE_EXTS);
    const track: MusicTrack = {
      id,
      title: meta.title ?? id,
      audio: `audio/${audioFile}`,
    };
    if (meta.artist) track.artist = meta.artist;
    if (meta.album) track.album = meta.album;
    if (coverFile) track.cover = `covers/${coverFile}`;
    tracks.push(track);
  }

  const lyrics: Record<string, string> = {};
  for (const lyricFile of lyricFiles) {
    try {
      const text = (await readFile(path.join(LYRIC_DIR, lyricFile), 'utf8')).trim();
      if (text) lyrics[stem(lyricFile)] = text;
    } catch {
      // 忽略无法读取的歌词文件
    }
  }

  await writeFile(path.join(OUT_DIR, 'playlist.json'), `${JSON.stringify(tracks, null, 2)}\n`, 'utf8');
  await writeFile(path.join(OUT_DIR, 'lyrics.json'), `${JSON.stringify(lyrics, null, 2)}\n`, 'utf8');
  console.log(
    `[music-import] 清单已生成：${tracks.length} 首曲目，${Object.keys(lyrics).length} 份歌词`,
  );
}

function parseArgs(argv: readonly string[]): { scanOnly: boolean; sourceDir: string } {
  const scanOnly = argv.includes('--scan');
  const index = argv.indexOf('--from');
  const from = index >= 0 ? argv[index + 1] : undefined;
  return { scanOnly, sourceDir: from ? path.resolve(process.cwd(), from) : SOURCE_DIR };
}

async function main(): Promise<void> {
  const { scanOnly, sourceDir } = parseArgs(process.argv.slice(2));
  if (!scanOnly) {
    if (await exists(sourceDir)) {
      await importFrom(sourceDir);
      await importQqAssets();
      await syncQqPlaylist();
      await syncJamendoPlaylist();
    } else {
      console.log(`[music-import] 未找到导入目录 ${sourceDir}，仅扫描 public/music 生成清单`);
    }
  }
  await rebuildManifest();
}

main().catch((error: unknown) => {
  console.error('[music-import] 导入失败', error);
  process.exit(1);
});
