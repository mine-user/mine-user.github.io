import type { MusicTrack } from '@/config/site';

const isQqTrack = (track: MusicTrack): boolean =>
  track.source === 'qq' || Boolean(track.qqMid);

/**
 * 本地导入清单中的标题在缺少 meta.json 时会回退为曲目 ID。
 * 合并 QQ 元数据时，这种占位标题不应覆盖 QQ 歌名。
 */
const isPlaceholderTitle = (track: MusicTrack): boolean =>
  track.title.trim().length === 0 || track.title === track.id;

const mergeQqAndLocalTrack = (qqTrack: MusicTrack, localTrack: MusicTrack): MusicTrack => {
  const localTitle = isPlaceholderTitle(localTrack) ? undefined : localTrack.title;

  return {
    ...qqTrack,
    ...localTrack,
    id: qqTrack.id,
    title: localTitle ?? qqTrack.title ?? localTrack.title,
    artist: localTrack.artist ?? qqTrack.artist,
    album: localTrack.album ?? qqTrack.album,
    audio: localTrack.audio ?? qqTrack.audio,
    cover: localTrack.cover ?? qqTrack.cover,
    pageUrl: localTrack.pageUrl ?? qqTrack.pageUrl,
    qqMid: qqTrack.qqMid ?? localTrack.qqMid,
    duration: localTrack.duration ?? qqTrack.duration,
    source: qqTrack.source ?? localTrack.source,
  };
};

/**
 * 合并本地曲库和 QQ 静态快照：
 * - 相同 ID 只保留一条，首次出现的位置决定列表顺序；
 * - 本地音频、封面和元数据优先，QQ 字段作为缺失值兜底；
 * - 本地只有音频文件、缺少歌名时，沿用 QQ 快照中的歌名和歌手。
 */
export function mergeMusicTracks(
  localTracks: readonly MusicTrack[],
  qqTracks: readonly MusicTrack[],
): MusicTrack[] {
  const merged = new Map<string, MusicTrack>();

  for (const track of [...localTracks, ...qqTracks]) {
    const existing = merged.get(track.id);
    if (!existing) {
      merged.set(track.id, track);
      continue;
    }

    const qqTrack = isQqTrack(existing)
      ? existing
      : isQqTrack(track)
        ? track
        : undefined;
    const localTrack = qqTrack === existing ? track : qqTrack === track ? existing : undefined;

    if (!qqTrack || !localTrack) {
      merged.set(track.id, { ...existing, ...track, id: existing.id });
      continue;
    }

    merged.set(track.id, mergeQqAndLocalTrack(qqTrack, localTrack));
  }

  return [...merged.values()];
}
