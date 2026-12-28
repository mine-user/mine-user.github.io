import type { MusicTrack } from '@/config/site';

const isQqTrack = (track: MusicTrack): boolean =>
  track.source === 'qq' || Boolean(track.qqMid);

/**
 * 本地导入清单中的标题在缺少 meta.json 时会回退为曲目 ID。
 * 合并 QQ/Jamendo 元数据时，这种占位标题不应覆盖外部歌名。
 */
const isPlaceholderTitle = (track: MusicTrack): boolean =>
  track.title.trim().length === 0 || track.title === track.id;

const mergePrimaryAndFallback = (
  primary: MusicTrack,
  fallback: MusicTrack,
): MusicTrack => {
  const primaryTitle = isPlaceholderTitle(primary) ? undefined : primary.title;

  return {
    ...fallback,
    ...primary,
    id: primary.id,
    title: primaryTitle ?? fallback.title ?? primary.title,
    artist: primary.artist ?? fallback.artist,
    album: primary.album ?? fallback.album,
    audio: primary.audio ?? fallback.audio,
    cover: primary.cover ?? fallback.cover,
    pageUrl: primary.pageUrl ?? fallback.pageUrl,
    licenseUrl: primary.licenseUrl ?? fallback.licenseUrl,
    licenseName: primary.licenseName ?? fallback.licenseName,
    qqMid: primary.qqMid ?? fallback.qqMid,
    duration: primary.duration ?? fallback.duration,
    source: primary.source ?? fallback.source,
  };
};

const mergeQqAndLocalTrack = (qqTrack: MusicTrack, localTrack: MusicTrack): MusicTrack =>
  mergePrimaryAndFallback(localTrack, qqTrack);

/**
 * 合并本地曲库、QQ 静态快照和 Jamendo 静态快照：
 * - 相同 ID 只保留一条，首次出现的位置决定列表顺序；
 * - 本地音频、封面和元数据优先，QQ 次之，Jamendo 作为补充；
 * - 本地只有音频文件、缺少歌名时，沿用外部快照中的歌名和歌手。
 */
export function mergeMusicTracks(
  localTracks: readonly MusicTrack[],
  qqTracks: readonly MusicTrack[],
  jamendoTracks: readonly MusicTrack[] = [],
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

  for (const jamendoTrack of jamendoTracks) {
    const existing = merged.get(jamendoTrack.id);
    if (!existing) {
      merged.set(jamendoTrack.id, jamendoTrack);
      continue;
    }

    // 同 ID 的本地/QQ 曲目优先；Jamendo 只补齐缺失字段。
    merged.set(jamendoTrack.id, mergePrimaryAndFallback(existing, jamendoTrack));
  }

  return [...merged.values()];
}
