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
 * music-source/ 约定（扁平目录，按同名文件配对）：
 *   <歌名>.mp3 / .m4a / .aac / .ogg / .wav / .flac   音频（必需）
 *   <歌名>.lrc                                       歌词（可选）
 *   <歌名>.jpg / .jpeg / .png / .webp                封面（可选）
 *   <歌名>.json                                      元数据（可选：{ "title", "artist", "album" }）
 *
 * 产物（public/music/）：
 *   playlist.json  曲目清单（MusicTrack[]，路径相对 /music/）
 *   lyrics.json    歌词映射（id -> LRC 文本）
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

function findExt(files: readonly string[], name: string, exts: readonly string[]): string | undefined {
  for (const ext of exts) {
    const hit = files.find((file) => stem(file) === name && extname(file) === ext);
    if (hit) return hit;
  }
  return undefined;
}

async function importFrom(sourceDir: string): Promise<void> {
  const entries = await readdir(sourceDir, { withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  const audioFiles = files
    .filter((file) => AUDIO_EXTS.includes(extname(file)))
    .sort((a, b) => a.localeCompare(b, 'zh-CN'));
  if (audioFiles.length === 0) {
    console.log(`[music-import] ${sourceDir} 下没有找到音频文件，改为仅扫描 public/music 重新生成清单`);
    return;
  }

  await ensureDirs();
  const usedIds = new Set<string>();
  let copied = 0;

  for (const audioFile of audioFiles) {
    const baseName = stem(audioFile);
    let id = toId(baseName) || 'track';
    if (usedIds.has(id)) {
      let suffix = 2;
      while (usedIds.has(`${id}-${suffix}`)) suffix += 1;
      id = `${id}-${suffix}`;
    }
    usedIds.add(id);

    const audioExt = extname(audioFile);
    await copyFile(path.join(sourceDir, audioFile), path.join(AUDIO_DIR, `${id}${audioExt}`));
    copied += 1;

    const coverFile = findExt(files, baseName, IMAGE_EXTS);
    if (coverFile) {
      await copyFile(path.join(sourceDir, coverFile), path.join(COVER_DIR, `${id}${extname(coverFile)}`));
    }

    const lyricFile = findExt(files, baseName, ['.lrc']);
    if (lyricFile) {
      await copyFile(path.join(sourceDir, lyricFile), path.join(LYRIC_DIR, `${id}.lrc`));
    }

    const metaFile = findExt(files, baseName, ['.json']);
    if (metaFile) {
      await copyFile(path.join(sourceDir, metaFile), path.join(AUDIO_DIR, `${id}.json`));
    }
  }

  console.log(`[music-import] 已导入 ${copied} 个音频文件到 public/music/`);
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
