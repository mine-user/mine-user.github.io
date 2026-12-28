'use client';

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

import { cn } from '@/lib/utils';

import { SITE_BASE_PATH, SITE_MUSIC, type MusicTrack } from '@/config/site';

import {
  setMusicCommandHandler,
  setMusicState,
  type MusicControlCommand,
} from './music-control-bus';
import { mergeMusicTracks } from './merge-tracks';
import { stripLrcTags } from './lyrics';

const STORAGE_KEY = 'site-music-index';
const MODE_KEY = 'site-music-mode';

/**
 * 播放模式说明：
 *  - list：顺序播放到头后从头开始（index + 1) % len）；
 *  - single：单曲循环，不切歌，复用 audio loop=true 或 fire ended；
 *  - shuffle：随机播放，ended 时遍历 tracks 随机选一首
 */
type PlayMode = 'list' | 'single' | 'shuffle';
const MODE_ORDER: readonly PlayMode[] = ['list', 'single', 'shuffle'];
const MODE_LABEL: Record<PlayMode, string> = {
  list: '列表循环',
  single: '单曲循环',
  shuffle: '随机播放',
};

// 本地曲库清单与 QQ 静态快照都随站点发布；播放器不实时请求 QQ 接口。
const MUSIC_ROOT = `${SITE_BASE_PATH}${SITE_MUSIC.baseUrl}`;
const DESKTOP_QUERY = '(min-width: 640px)';

const subscribeDesktopMedia = (onChange: () => void) => {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
};

const getDesktopMediaMatches = () => window.matchMedia(DESKTOP_QUERY).matches;

/** 把清单里的相对路径（audio/xxx.mp3）解析为带部署前缀的站点地址；绝对 URL 原样保留 */
const resolveMusicAsset = (assetPath: string): string => {
  if (/^https?:\/\//i.test(assetPath)) return assetPath;
  if (assetPath.startsWith('/')) return `${SITE_BASE_PATH}${assetPath}`;
  return `${MUSIC_ROOT}/${assetPath.replace(/^\/+/, '')}`;
};

const isMusicTrack = (value: unknown): value is MusicTrack => {
  if (!value || typeof value !== 'object') return false;
  const track = value as Partial<MusicTrack>;
  return (
    typeof track.id === 'string' &&
    track.id.length > 0 &&
    typeof track.title === 'string' &&
    ((typeof track.audio === 'string' && track.audio.length > 0) ||
      (typeof track.pageUrl === 'string' && track.pageUrl.length > 0))
  );
};

const normalizeMusicTrack = (track: MusicTrack): MusicTrack => ({
  ...track,
  audio: track.audio ? resolveMusicAsset(track.audio) : undefined,
  cover: track.cover ? resolveMusicAsset(track.cover) : undefined,
});

const readTrackArray = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray((value as { tracks?: unknown[] }).tracks)) {
    return (value as { tracks: unknown[] }).tracks;
  }
  return [];
};

const normalizePlaylist = (value: unknown): MusicTrack[] =>
  readTrackArray(value)
    .filter(isMusicTrack)
    .map(normalizeMusicTrack);

// 歌词映射（导入脚本生成的 lyrics.json）：模块级缓存，加载失败记为 null 不再重试
let lyricsMap: Record<string, string> | null | undefined;
const loadLyricsMap = async (): Promise<Record<string, string> | null> => {
  if (lyricsMap !== undefined) return lyricsMap;
  try {
    const res = await fetch(`${MUSIC_ROOT}/${SITE_MUSIC.lyricsFile}`, { cache: 'no-store' });
    lyricsMap = res.ok ? ((await res.json()) as Record<string, string>) : null;
  } catch {
    lyricsMap = null;
  }
  return lyricsMap;
};

const EMPTY_TRACK: MusicTrack = { id: '', title: '未知歌曲', audio: '' };

const readSavedMode = (): PlayMode => {
  if (typeof window === 'undefined') return 'list';
  const s = window.localStorage.getItem(MODE_KEY);
  return s === 'single' || s === 'shuffle' ? s : 'list';
};

/** 列表行高：size-8 32px + button 边距 12px = 44px */
const ROW_HEIGHT = 44;
/** 虚拟列表上下预加载行数 */
const OVERSCAN = 4;
interface LyricLine {
  time: number;
  text: string;
}

type LyricsStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'unsupported' | 'error';
type CachedLyrics = {
  lines: readonly LyricLine[];
  status: Extract<LyricsStatus, 'ready' | 'empty' | 'unsupported'>;
};

function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const text = stripLrcTags(rawLine).trim();
    if (!text) continue;

    for (const match of rawLine.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)) {
      const milliseconds = Number((match[3] ?? '0').padEnd(3, '0').slice(0, 3));
      lines.push({
        time: Number(match[1]) * 60 + Number(match[2]) + milliseconds / 1000,
        text,
      });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

function findActiveLyric(lines: readonly LyricLine[], time: number): number {
  let low = 0;
  let high = lines.length - 1;
  let active = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (lines[middle].time <= time) {
      active = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return active;
}

const readSavedIndex = (length: number): number => {
  if (typeof window === 'undefined' || length === 0) return 0;
  const saved = Number(window.localStorage.getItem(STORAGE_KEY));
  return Number.isInteger(saved) && saved >= 0 && saved < length ? saved : 0;
};

type IconButtonProps = React.ComponentPropsWithoutRef<'button'> & {
  label: string;
};

const IconButton: React.FC<IconButtonProps> = ({ label, className, children, ...props }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        aria-label={label}
        className={cn(
          'grid size-7 shrink-0 place-items-center rounded-full text-white/55 transition-colors',
          'hover:bg-white/[0.06] hover:text-[color:var(--accent-ink-strong)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--accent-ink)]',
          'disabled:cursor-wait disabled:opacity-40 disabled:hover:bg-transparent',
          className,
        )}
        {...props}
      >
        {children}
      </button>
    </TooltipTrigger>
    <TooltipContent sideOffset={12}>{label}</TooltipContent>
  </Tooltip>
);

const MusicIcon: React.FC<{ spinning?: boolean }> = ({ spinning }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={cn('size-5', spinning && 'animate-spin')}
  >
    <path d="M9 18V6l10-2v12" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="16" cy="16" r="3" />
  </svg>
);

const PlaylistLoadingIcon: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className="size-5 animate-spin"
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.5" />
    <path
      d="M21 12a9 9 0 0 0-9-9"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  </svg>
);

const PlayIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3.5 fill-current">
    <path d="M8 5.5v13l10-6.5-10-6.5Z" />
  </svg>
);

const PauseIcon: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
    className="size-3.5"
  >
    <path d="M9 5v14M15 5v14" />
  </svg>
);

const PrevIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3.5 fill-current">
    <path d="M7 5h2v14H7zM19 5v14l-9-7 9-7Z" />
  </svg>
);

const NextIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3.5 fill-current">
    <path d="M15 5h2v14h-2zM5 5v14l9-7-9-7Z" />
  </svg>
);

const VolumeIcon: React.FC<{ muted: boolean }> = ({ muted }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="size-3.5"
  >
    <path d="M4 9v6h4l5 4V5L8 9H4Z" />
    {muted ? <path d="m17 9 4 6M21 9l-4 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7" />}
  </svg>
);

const ListIcon: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="size-3.5"
  >
    <path d="M4 6h10M4 12h10M4 18h7" />
    <circle cx="18" cy="16" r="2.4" />
    <path d="M20.4 16V9.5l-3 .7" />
  </svg>
);

const LyricsIcon: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="size-3.5"
  >
    <path d="M5 4h14v16H5ZM8 8h8M8 12h8M8 16h5" />
  </svg>
);

const ModeLoopIcon: React.FC<{ mode: PlayMode }> = ({ mode }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="size-3.5"
  >
    {/* 循环箭头表示 loop，中间数字 1 / 交叉线 */}
    <path d="m17 2 4 4-4 4" />
    <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
    <path d="m7 22-4-4 4-4" />
    <path d="M21 13v1a4 4 0 0 1-4 4H3" />
    {mode === 'single' ? <text x="12" y="14.6" textAnchor="middle" fontSize="9" fontWeight="700" fill="currentColor" stroke="none">1</text> : null}
    {mode === 'shuffle' ? <path d="m7 9 4 6M7 15l4-6" strokeWidth="1.5" /> : null}
  </svg>
);

interface PlaylistRowProps {
  track: MusicTrack;
  index: number;
  active: boolean;
  playing: boolean;
  onSelect: (index: number) => void;
}

const PlaylistRow = React.memo(function PlaylistRow({
  track,
  index,
  active,
  playing,
  onSelect,
}: PlaylistRowProps) {
  return (
    <li style={{ height: ROW_HEIGHT }}>
      <button
        type="button"
        aria-current={active ? 'true' : undefined}
        aria-label={track.title}
        onClick={() => onSelect(index)}
        className={cn(
          'flex h-full w-full items-center gap-2.5 px-2.5 text-left transition-colors',
          active
            ? 'bg-white/[0.06]'
            : 'hover:bg-white/[0.04] focus-visible:bg-white/[0.06]',
          'focus-visible:outline-none disabled:cursor-wait disabled:opacity-60',
        )}
      >
        <span className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-md bg-white/[0.05] text-white/60">
          {track.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={track.cover}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-cover"
            />
          ) : (
            <MusicIcon />
          )}
          {active && playing ? (
            <span
              aria-hidden="true"
              className="absolute inset-0 grid place-items-center bg-black/50 text-[color:var(--accent-ink)]"
            >
              <PauseIcon />
            </span>
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-xs',
                active
                  ? 'font-semibold text-[color:var(--accent-ink-strong)]'
                  : 'text-white/80',
              )}
            >
              {track.title}
            </span>
            {track.source === 'qq' ? (
              <span className="shrink-0 rounded border border-white/15 px-1 py-px text-[9px] leading-tight text-white/45">
                QQ
              </span>
            ) : null}
            {track.source === 'jamendo' ? (
              <span className="shrink-0 rounded border border-white/15 px-1 py-px text-[9px] leading-tight text-white/45">
                JM
              </span>
            ) : null}
          </span>
          <span className="block truncate text-[10px] leading-tight text-white/45">
            {track.artist || '未知歌手'}
          </span>
        </span>
        {active ? (
          <span
            aria-hidden="true"
            className="h-6 w-[2px] shrink-0 rounded-full bg-[color:var(--accent-ink)]"
          />
        ) : null}
      </button>
    </li>
  );
});

export const MusicPlayer: React.FC = () => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const pendingPlayRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lyricsRef = useRef<HTMLDivElement>(null);
  const lyricsCacheRef = useRef(new Map<string, CachedLyrics>());
  const failedSrcRef = useRef(new Set<string>());

  const isDesktop = useSyncExternalStore(
    subscribeDesktopMedia,
    getDesktopMediaMatches,
    () => false,
  );
  // SSR 首帧无法判断移动端，先输出由 CSS 隐藏的桌面占位；水合后再卸载移动端节点。
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [expanded, setExpanded] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricLines, setLyricLines] = useState<readonly LyricLine[]>([]);
  const [lyricsStatus, setLyricsStatus] = useState<LyricsStatus>('idle');
  const [lyricsLoadedKey, setLyricsLoadedKey] = useState<string>('');
  // 记录滚动位置以计算虚拟列表，避免频繁的 setState 60fps 触发重排
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(0);
  const [tracks, setTracks] = useState<readonly MusicTrack[]>([]);
  const [playlistLoading, setPlaylistLoading] = useState(true);
  const [playlistError, setPlaylistError] = useState(false);
  const [index, setIndex] = useState(() => readSavedIndex(0));
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [mode, setMode] = useState<PlayMode>(readSavedMode);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const consecutiveFailuresRef = useRef(0);

  const syncPlayingFromMedia = useCallback((media: HTMLMediaElement) => {
    setPlaying(!media.paused && !media.ended);
  }, []);

  /** play() 被浏览器拒绝时的处理：自动播放策略拦截，记录 pendingPlayRef，用户交互后恢复播放 */
  const handlePlayRejected = useCallback(
    (media: HTMLMediaElement, error: unknown) => {
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError') {
        pendingPlayRef.current = true;
        setPlaying(false);
        setNotice('播放被浏览器拦截，请点击播放按钮或进行页面交互');
        return;
      }
      syncPlayingFromMedia(media);
    },
    [syncPlayingFromMedia],
  );

  const current = tracks[index] ?? tracks[0] ?? EMPTY_TRACK;
  const hasTrack = tracks.length > 0;
  const currentId = current.id;
  const currentIdRef = useRef(currentId);
  const currentSrc = current.audio || undefined;

  useLayoutEffect(() => {
    currentIdRef.current = currentId;
  }, [currentId]);
  const lyricKey = currentId || undefined;

  // 桌面端且启用音乐组件时，获取播放列表；移动端不请求以减少带宽和性能损耗
  useEffect(() => {
    if (!isDesktop || !SITE_MUSIC.enabled) return;
    let cancelled = false;
    setPlaylistLoading(true);
    setPlaylistError(false);
    setTracks([]);

    const fetchJson = async (url: string): Promise<unknown> => {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    };

    // 各音源独立到达后立即合并上屏，避免最慢的 JSON 阻塞整个列表。
    const playlistSources = {
      local: [] as MusicTrack[],
      qq: [] as MusicTrack[],
      jamendo: [] as MusicTrack[],
    };

    const applyPlaylist = () => {
      if (cancelled) return;

      // 相同曲目 ID 只保留一条：本地音频和元数据优先，QQ/Jamendo 字段用于兜底。
      const list = mergeMusicTracks(
        playlistSources.local,
        playlistSources.qq,
        playlistSources.jamendo,
      );
      if (list.length === 0) return;

      const activeId = currentIdRef.current;
      setTracks(list);
      setIndex((prev) => {
        // 音源分批到达可能改变顺序，优先按当前曲目 ID 保持播放位置。
        if (activeId) {
          const nextIndex = list.findIndex((track) => track.id === activeId);
          if (nextIndex >= 0) return nextIndex;
        }
        return Math.min(Math.max(prev, 0), list.length - 1);
      });
    };

    const loadPlaylistSource = async (
      key: keyof typeof playlistSources,
      filename: string,
    ): Promise<void> => {
      try {
        const json = await fetchJson(`${MUSIC_ROOT}/${filename}`);
        if (cancelled) return;
        playlistSources[key] = normalizePlaylist(json);
      } catch {
        if (cancelled) return;
        // 快照缺失或过期时允许失败，只保留已成功加载的音源。
        playlistSources[key] = [];
      }
      applyPlaylist();
    };

    void Promise.allSettled([
      loadPlaylistSource('local', SITE_MUSIC.playlistFile),
      loadPlaylistSource('qq', SITE_MUSIC.qqPlaylistFile),
      loadPlaylistSource('jamendo', SITE_MUSIC.jamendoPlaylistFile),
    ]).then(() => {
      if (cancelled) return;
      setPlaylistLoading(false);
      const hasAnyTrack = Object.values(playlistSources).some(
        (source) => source.length > 0,
      );
      setPlaylistError(!hasAnyTrack);
      if (!hasAnyTrack) setNotice('播放列表加载失败');
    });

    return () => {
      cancelled = true;
    };
  }, [isDesktop]);

  // 歌词加载：切换到当前曲目后即可读取，不要求音频已经开始播放；
  // 这样暂停、音频加载失败或仅查看歌词面板时也能展示已有歌词。
  useEffect(() => {
    if (!lyricKey) {
      setLyricLines([]);
      setLyricsLoadedKey('');
      setLyricsStatus('idle');
      return;
    }

    const cached = lyricsCacheRef.current.get(lyricKey);
    if (cached) {
      setLyricLines(cached.lines);
      setLyricsLoadedKey(lyricKey);
      setLyricsStatus(cached.status);
      return;
    }

    let cancelled = false;
    setLyricsStatus('loading');
    setLyricsLoadedKey(lyricKey);
    void (async () => {
      try {
        // 本地歌词映射（导入脚本从 music-source 的 .lrc 生成）
        const lyricsMap = await loadLyricsMap();
        if (cancelled) return;

        if (lyricsMap === null) {
          setLyricLines([]);
          setLyricsStatus('error');
          return;
        }

        const lyricText = lyricsMap[lyricKey] ?? '';
        const lines = parseLrc(lyricText);
        const status: CachedLyrics['status'] = !lyricText.trim()
          ? 'empty'
          : lines.length > 0
            ? 'ready'
            : 'unsupported';
        const result: CachedLyrics = { lines, status };
        lyricsCacheRef.current.set(lyricKey, result);
        setLyricLines(lines);
        setLyricsStatus(status);
      } catch {
        if (!cancelled) {
          setLyricLines([]);
          setLyricsStatus('error');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lyricKey]);

  const displayedLyrics = lyricsLoadedKey === lyricKey ? lyricLines : [];
  const activeLyricIndex = findActiveLyric(displayedLyrics, currentTime);

  useEffect(() => {
    if (!lyricsOpen || activeLyricIndex < 0) return;
    const container = lyricsRef.current;
    const activeLine = container?.querySelector<HTMLElement>('[data-active="true"]');
    if (!container || !activeLine) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    activeLine.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [lyricsOpen, activeLyricIndex, lyricKey]);

  const seekTo = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.min(Math.max(0, time), audio.duration);
    setCurrentTime(audio.currentTime);
  }, []);

  const switchTrack = useCallback(
    (nextIndex: number, autoplay: boolean) => {
      if (tracks.length === 0) return;
      const normalized = ((nextIndex % tracks.length) + tracks.length) % tracks.length;

      if (normalized === index) {
        const audio = audioRef.current;
        if (audio && autoplay && audio.paused) {
          setPlaying(true);
          void audio.play().catch(() => syncPlayingFromMedia(audio));
        }
        return;
      }

      pendingPlayRef.current = autoplay;
      // 更新 playing 状态 + UI 切换，等待 audio 的 onPlay 事件同步实际播放状态
      // 避免直接调用 play() 触发 NotAllowedError，让 useEffect 处理播放逻辑
      setPlaying(autoplay);
      setIndex(normalized);
      setCurrentTime(0);
      setDuration(0);
    },
    [tracks, index, syncPlayingFromMedia],
  );

  const handleSelectTrack = useCallback(
    (nextIndex: number) => {
      const track = tracks[nextIndex];
      if (!track) return;

      // 快照中没有可用直链时，打开官方详情页作为兜底。
      if (!track.audio && track.pageUrl) {
        window.open(track.pageUrl, '_blank', 'noopener,noreferrer');
        return;
      }

      switchTrack(nextIndex, true);
    },
    [tracks, switchTrack],
  );

  /** 寻找下一首未失败的曲目；全部失败时返回 -1 */
  const pickNextTrack = useCallback(
    (fromIndex: number): number => {
      if (tracks.length === 0) return -1;
      for (let step = 1; step <= tracks.length; step += 1) {
        const candidate = (fromIndex + step) % tracks.length;
        const track = tracks[candidate];
        if (!track?.id || failedSrcRef.current.has(track.id)) continue;
        return candidate;
      }
      return -1;
    },
    [tracks],
  );

  // 本地音频加载失败（文件缺失 / 格式不支持）：标记该曲并自动切换到下一首
  const handleAudioError = useCallback(() => {
    if (!currentSrc || tracks.length === 0) return;

    setPlaying(false);
    if (currentId) failedSrcRef.current.add(currentId);

    consecutiveFailuresRef.current += 1;
    if (consecutiveFailuresRef.current > tracks.length) {
      setNotice('音频加载失败，可能是本地文件缺失或 QQ 临时地址已过期');
      return;
    }

    const next = pickNextTrack(index);
    if (next >= 0) {
      setNotice('音频加载失败，自动切换下一首');
      switchTrack(next, true);
      return;
    }
    setNotice('无可播放曲目');
  }, [currentSrc, currentId, index, tracks, switchTrack, pickNextTrack]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (playlistLoading || !audio || !hasTrack) return;

    // 如果 playing 为 false，说明当前处于暂停状态，尝试调用 play()
    // 注意：浏览器可能阻止自动播放，需用户交互后调用
    // paused 为 true 时，调用 play() 会触发 NotAllowedError，需要 handlePlayRejected 处理
    // 如果 playing 为 true，调用 pause() 暂停播放
    if (!playing) {
      setPlaying(true);
      pendingPlayRef.current = false;
      void audio.play().catch((error: unknown) => handlePlayRejected(audio, error));
    } else {
      pendingPlayRef.current = false;
      setPlaying(false);
      audio.pause();
    }
  }, [hasTrack, playing, playlistLoading, handlePlayRejected]);

  useEffect(() => {
    setMusicState({
      loading: playlistLoading,
      error: playlistError,
      playing,
      currentId,
      tracks,
    });
  }, [playlistLoading, playlistError, playing, currentId, tracks]);

  useEffect(() => {
    setMusicCommandHandler(async (command: MusicControlCommand) => {
      if (playlistLoading) {
        return { ok: false, action: command.action, error: 'playlist-loading' };
      }
      if (tracks.length === 0) {
        return { ok: false, action: command.action, error: 'playlist-empty' };
      }

      const currentTrack = tracks[index] ?? tracks[0];

      if (command.action === 'play') {
        if (!playing) toggle();
        return {
          ok: true,
          action: command.action,
          currentId: currentTrack.id,
          playing: true,
        };
      }

      if (command.action === 'pause') {
        if (playing) toggle();
        return {
          ok: true,
          action: command.action,
          currentId: currentTrack.id,
          playing: false,
        };
      }

      if (command.action === 'toggle') {
        toggle();
        return {
          ok: true,
          action: command.action,
          currentId: currentTrack.id,
          playing: !playing,
        };
      }

      if (command.action === 'next') {
        switchTrack(index + 1, playing);
        return {
          ok: true,
          action: command.action,
          currentId: tracks[(index + 1) % tracks.length]?.id ?? currentTrack.id,
          playing,
        };
      }

      if (command.action === 'previous') {
        switchTrack(index - 1, playing);
        return {
          ok: true,
          action: command.action,
          currentId:
            tracks[(index - 1 + tracks.length) % tracks.length]?.id ?? currentTrack.id,
          playing,
        };
      }

      let selectedIndex = -1;
      if (typeof command.index === 'number' && Number.isInteger(command.index)) {
        if (command.index >= 0 && command.index < tracks.length) {
          selectedIndex = command.index;
        }
      } else if (command.id) {
        selectedIndex = tracks.findIndex((track) => track.id === command.id);
      } else if (command.query?.trim()) {
        const keyword = command.query.trim().toLowerCase();
        selectedIndex = tracks.findIndex((track) =>
          [track.title, track.artist, track.album, track.id]
            .filter(Boolean)
            .some((field) => field?.toLowerCase().includes(keyword)),
        );
      }

      if (selectedIndex < 0) {
        return {
          ok: false,
          action: command.action,
          error: 'track-not-found',
        };
      }

      const selectedTrack = tracks[selectedIndex];
      handleSelectTrack(selectedIndex);

      return {
        ok: true,
        action: command.action,
        currentId: selectedTrack.id,
        selectedId: selectedTrack.id,
        playing: Boolean(selectedTrack.audio),
        externalPage:
          !selectedTrack.audio && selectedTrack.pageUrl ? selectedTrack.pageUrl : undefined,
      };
    });

    return () => setMusicCommandHandler(null);
  }, [
    playlistLoading,
    playlistError,
    playing,
    currentId,
    index,
    tracks,
    toggle,
    switchTrack,
    handleSelectTrack,
  ]);

  useEffect(() => {
    if (!isDesktop || tracks.length === 0 || typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, String(index));
  }, [isDesktop, index, tracks.length]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(undefined), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    // 当前曲目没有本地音频路径时清空 src；pendingPlayRef 为 true 表示切换曲目需要自动播放
    if (!currentSrc) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      return;
    }

    // src 发生变化时，调用 play() 开始播放
    // preload="none" 避免自动加载音频，节省带宽
    // 当 pendingPlayRef 为 true 时，表示用户已交互或自动切歌，可以安全调用 play()
    if (!pendingPlayRef.current) return;

    pendingPlayRef.current = false;
    void audio.play().catch((error: unknown) => handlePlayRejected(audio, error));
  }, [currentSrc, handlePlayRejected]);

  useEffect(() => {
    const sync = () => {
      const audio = audioRef.current;
      if (audio) syncPlayingFromMedia(audio);
    };

    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pageshow', sync);
    };
  }, [syncPlayingFromMedia]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.muted = muted;
  }, [muted]);

  // 单曲循环模式：设置 audio.loop = true，当 mode === 'single' 时启用
  // 注意：deps 依赖 currentSrc，避免 src 变化时 loop 状态不一致
  useEffect(() => {
    if (audioRef.current) audioRef.current.loop = mode === 'single';
  }, [mode, currentSrc]);

  useEffect(() => {
    if (!isDesktop || typeof window === 'undefined') return;
    window.localStorage.setItem(MODE_KEY, mode);
  }, [isDesktop, mode]);

  const cycleMode = useCallback(() => {
    setMode((m) => MODE_ORDER[(MODE_ORDER.indexOf(m) + 1) % MODE_ORDER.length]);
  }, []);

  // 封面图预加载优化：分批加载 + 优先可见区域 + 空闲时加载剩余
  // 避免一次性预加载 50~100+ 张图片阻塞主线程，导致鼠标特效掉帧
  useEffect(() => {
    if (!listOpen || tracks.length === 0) return;

    let cancelled = false;

    const loadCovers = (
      startIdx: number,
      endIdx: number,
      batchSize: number,
    ) => {
      const slice = tracks
        .slice(Math.max(0, startIdx), Math.min(tracks.length, endIdx))
        .filter((t) => t.cover);

      for (const track of slice.slice(0, batchSize)) {
        if (cancelled) break;
        
        // ✅ 修复 TS2322 报错：显式检查并跳过 undefined，让 TS 确认 track.cover 是 string
        if (!track.cover) continue;

        const image = new Image();
        image.decoding = 'async';
        image.src = track.cover;
        void image.decode().catch(() => {});
      }
    };

    // 第一批：优先加载可见区域 + 上下各 4 首缓冲区（约 12~16 张）
    const visibleStart = Math.floor(scrollTop / ROW_HEIGHT);
    const visibleCount = Math.ceil(viewportH / ROW_HEIGHT);
    const visibleEnd = visibleStart + visibleCount;

    loadCovers(visibleStart - OVERSCAN, visibleEnd + OVERSCAN, 16);

    // 第二批：使用 requestIdleCallback 空闲时加载剩余封面
    const loadRemaining = () => {
      if (cancelled) return;

      const loadedEnd = Math.min(tracks.length, visibleEnd + OVERSCAN);
      const loadedStart = Math.max(0, visibleStart - OVERSCAN);

      // 加载可见区域之后的封面
      if (loadedEnd < tracks.length) {
        loadCovers(loadedEnd, tracks.length, 8);
      }
      // 加载可见区域之前的封面（如果还没加载完）
      if (loadedStart > 0) {
        loadCovers(0, loadedStart, 8);
      }
    };

    let idleId: number | undefined;
    if (typeof requestIdleCallback !== 'undefined') {
      idleId = requestIdleCallback(loadRemaining, { timeout: 2000 });
    } else {
      idleId = window.setTimeout(loadRemaining, 150) as unknown as number;
    }

    return () => {
      cancelled = true;
      if (typeof requestIdleCallback !== 'undefined' && idleId !== undefined) {
        cancelIdleCallback?.(idleId);
      } else if (idleId !== undefined) {
        clearTimeout(idleId as unknown as number);
      }
    };
  }, [listOpen, tracks, scrollTop, viewportH]);

  // 虚拟列表滚动同步：记录 scrollTop 和 viewportH，避免频繁 setState 导致 60fps 触发重排
  useLayoutEffect(() => {
    if (!listOpen) return;
    const el = listRef.current;
    if (!el) return;
    const sync = () => {
      const s = el.scrollTop;
      setViewportH(el.clientHeight);
      // 减少 setState 频率：仅在跨越行边界时更新，避免 60fps 触发重渲染
      setScrollTop((prev) =>
        Math.floor(prev / ROW_HEIGHT) === Math.floor(s / ROW_HEIGHT) ? prev : s,
      );
    };
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', sync);
      ro.disconnect();
    };
  }, [listOpen]);

  // 自动滚动到当前播放曲目：当 listOpen 或 index 变化时，滚动到对应位置
  // 使用 scrollIntoView 的 block: 'nearest' 避免不必要的滚动
  // 虚拟列表已实现 scrollTop 同步，此处仅处理首次打开或切换曲目时的自动滚动
  useLayoutEffect(() => {
    if (!listOpen) return;
    const el = listRef.current;
    if (!el) return;
    const top = index * ROW_HEIGHT;
    const bottom = top + ROW_HEIGHT;
    if (top < el.scrollTop) {
      el.scrollTop = top;
    } else if (bottom > el.scrollTop + el.clientHeight) {
      el.scrollTop = bottom - el.clientHeight;
    }
    setScrollTop(el.scrollTop);
    setViewportH(el.clientHeight);
  }, [listOpen, index]);

  useEffect(() => {
    if (!isDesktop) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key.toLowerCase() !== 'm') return;

      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.isContentEditable ||
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (isTyping) return;

      event.preventDefault();
      toggle();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDesktop, toggle]);

  if (!SITE_MUSIC.enabled) return null;
  if (hydrated && !isDesktop) return null;

  const progress = Number.isFinite(duration) && duration > 0 ? (currentTime / duration) * 100 : 0;
  const toggleLabel = playlistLoading
    ? '音乐列表加载中'
    : playlistError
      ? '音乐列表加载失败'
      : !hasTrack
        ? '暂无曲目'
        : playing
          ? '暂停播放'
          : '播放音乐';

  // 虚拟列表视口计算：基于 scrollTop 和 OVERSCAN，避免渲染过多 DOM 节点
  // viewportH 默认 420，最大 420（适配列表高度）
  const listViewportH = viewportH || 420;
  const vStart = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const vEnd = Math.min(
    tracks.length,
    Math.ceil((scrollTop + listViewportH) / ROW_HEIGHT) + OVERSCAN,
  );

  return (
    <div
      aria-busy={playlistLoading}
      onMouseEnter={() => {
        if (!playlistLoading) setExpanded(true);
      }}
      onMouseLeave={() => {
        setExpanded(false);
        setListOpen(false);
        setLyricsOpen(false);
      }}
      className="fixed bottom-5 right-[var(--desktop-edge-inset)] z-40 hidden flex-col items-end gap-2 sm:flex"
    >
      <audio
        ref={audioRef}
        src={currentSrc || undefined}
        // 禁用预加载：避免自动加载音频，减少首屏带宽消耗
        preload="none"
        onPlay={(event) => syncPlayingFromMedia(event.currentTarget)}
        onPlaying={(event) => syncPlayingFromMedia(event.currentTarget)}
        onPause={(event) => {
          // 没有本地音频路径时忽略；用户手动暂停时同步 playing 状态
          if (!currentSrc) return;
          const media = event.currentTarget;
          window.requestAnimationFrame(() => syncPlayingFromMedia(media));
        }}
        onCanPlay={() => {
          consecutiveFailuresRef.current = 0;
          if (currentId) failedSrcRef.current.delete(currentId);
        }}
        onEnded={() => {
          setPlaying(false);
          // 单曲循环模式下 audio.loop 已处理，不需要手动切换
          // 列表循环或随机播放：根据 mode 切换下一首
          if (mode === 'shuffle' && tracks.length > 1) {
            const playable = tracks
              .map((track, position) => ({ track, position }))
              .filter(({ track }) => Boolean(track.id));
            if (playable.length === 0) return;
            let picked = playable[0];
            while (picked.position === index && playable.length > 1) {
              picked = playable[Math.floor(Math.random() * playable.length)];
            }
            switchTrack(picked.position, true);
            return;
          }
          switchTrack(index + 1, true);
        }}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onError={handleAudioError}
      />

      {notice ? (
        <p
          role="status"
          className="max-w-[min(320px,calc(100vw-2rem))] rounded-lg border border-[color:var(--hairline)] bg-[#121720]/90 px-3 py-2 text-[11px] leading-snug text-white/70 backdrop-blur-md"
        >
          {notice}
        </p>
      ) : null}

      {lyricsOpen ? (
        <div
          id="site-music-lyrics"
          role="dialog"
          aria-label="歌词面板"
          className={cn(
            'w-[min(320px,calc(100vw-2rem))] overflow-hidden rounded-xl',
            'border border-[color:var(--hairline)] bg-[#121720]/90 shadow-2xl backdrop-blur-md',
          )}
        >
          <div className="border-b border-[color:var(--hairline)] px-4 py-3">
            <p className="truncate text-xs font-semibold text-[color:var(--accent-ink-strong)]">
              {current.title}
            </p>
            <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[10px] text-white/45">
              {current.pageUrl ? (
                <a
                  href={current.pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 truncate transition-colors hover:text-white/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--accent-ink)]"
                >
                  {current.artist || '未知歌手'}
                </a>
              ) : (
                <span className="min-w-0 truncate">{current.artist || '未知歌手'}</span>
              )}
              {current.licenseUrl ? (
                <a
                  href={current.licenseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={current.licenseName || '查看曲目许可'}
                  className="shrink-0 underline decoration-dotted underline-offset-2 transition-colors hover:text-white/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--accent-ink)]"
                >
                  {current.licenseName || '许可'}
                </a>
              ) : null}
            </div>
          </div>
          <div
            ref={lyricsRef}
            className="scrollbar-slim h-60 overflow-y-auto overscroll-contain px-3 py-24"
          >
            {lyricsStatus === 'loading' ? (
              <p className="py-8 text-center text-xs text-white/45">加载中...</p>
            ) : lyricsStatus === 'error' ? (
              <p className="py-8 text-center text-xs text-white/45">歌词加载失败，请重试</p>
            ) : lyricsStatus === 'empty' ? (
              <p className="py-8 text-center text-xs text-white/45">暂无歌词</p>
            ) : lyricsStatus === 'unsupported' ? (
              <p className="py-8 text-center text-xs text-white/45">歌词格式暂不支持</p>
            ) : displayedLyrics.length === 0 ? (
              <p className="py-8 text-center text-xs text-white/45">暂无歌词</p>
            ) : (
              displayedLyrics.map((line, lineIndex) => (
                <button
                  key={`${line.time}-${lineIndex}`}
                  type="button"
                  data-active={lineIndex === activeLyricIndex ? 'true' : undefined}
                  aria-current={lineIndex === activeLyricIndex ? 'true' : undefined}
                  aria-label={`跳转至 ${Math.floor(line.time / 60)} 分 ${Math.floor(line.time % 60)} 秒：${line.text}`}
                  onClick={() => seekTo(line.time)}
                  className={cn(
                    'my-2 block min-h-7 w-full rounded-md px-2 py-1.5 text-center text-sm leading-6 transition-colors',
                    'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--accent-ink)]',
                    lineIndex === activeLyricIndex
                      ? 'bg-white/[0.06] font-semibold text-[color:var(--accent-ink-strong)]'
                      : 'text-white/40 hover:bg-white/[0.03] hover:text-white/70',
                  )}
                >
                  {line.text}
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}

      {listOpen ? (
        <div
          id="site-music-playlist"
          ref={listRef}
          role="dialog"
          aria-label="播放列表"
          className={cn(
            'scrollbar-slim w-[280px] max-h-[min(420px,60vh)] overflow-y-auto overscroll-contain rounded-xl',
            'border border-[color:var(--hairline)] bg-[#121720]/85 shadow-2xl backdrop-blur-md',
          )}
        >
          {/* 虚拟列表：动态 padding 代替 ul padding，避免滚动跳动 */}
          <ul
            className="flex flex-col"
            style={{
              paddingTop: vStart * ROW_HEIGHT + 4,
              paddingBottom: Math.max(0, (tracks.length - vEnd) * ROW_HEIGHT) + 4,
            }}
          >
            {tracks.slice(vStart, vEnd).map((track, i) => {
              const idx = vStart + i;
              return (
                <PlaylistRow
                  key={`${track.id}-${idx}`}
                  track={track}
                  index={idx}
                  active={idx === index}
                  playing={playing}
                  onSelect={handleSelectTrack}
                />
              );
            })}
          </ul>
        </div>
      ) : null}

      <div
        className={cn(
          'relative flex items-center overflow-hidden rounded-full',
          'transition-[max-width,height,padding,gap,border-color,background-color] duration-300 ease-out',
          expanded
            ? 'h-[2.875rem] max-w-[calc(100vw-2rem)] gap-2 border border-[color:var(--hairline)] bg-[#121720]/45 px-1.5 backdrop-blur-md'
            : 'h-[46px] max-w-[46px] gap-0 border border-transparent bg-transparent p-0',
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={toggle}
              aria-label={toggleLabel}
              disabled={playlistLoading || !hasTrack}
              className={cn(
                'relative grid shrink-0 place-items-center overflow-hidden rounded-full',
                'bg-gradient-to-br from-[#37eff9]/20 via-[#0091e4]/20 to-[#64c6f4]/20',
                'text-[color:var(--accent-ink)] ring-1 ring-[color:var(--hairline)]',
                'transition-[width,height,transform,color] hover:scale-105 hover:text-[color:var(--accent-ink-strong)]',
                'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--accent-ink)] disabled:cursor-wait disabled:hover:scale-100',
                expanded ? 'size-9' : 'size-[44px]',
              )}
            >
              {playlistLoading ? (
                <PlaylistLoadingIcon />
              ) : playing && current.cover ? (
                <span
                  aria-hidden="true"
                  className="size-full animate-spin rounded-full bg-cover bg-center"
                  style={{ backgroundImage: `url("${current.cover}")` }}
                />
              ) : (
                <MusicIcon spinning={playing} />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent sideOffset={12}>
            {toggleLabel}
            {!playlistLoading && !playing ? '（Shift + M）' : ''}
          </TooltipContent>
        </Tooltip>

        <button
          type="button"
          onClick={toggle}
          className={cn(
            'min-w-0 text-left transition-[max-width,opacity] duration-300 ease-out focus-visible:outline-none',
            expanded ? 'max-w-[8.5rem] opacity-100' : 'max-w-0 opacity-0',
          )}
          aria-label={toggleLabel}
          disabled={playlistLoading || !hasTrack}
        >
          <span className="block max-w-[8.5rem] truncate text-xs font-semibold text-white/70">
            {playlistLoading
              ? '音乐加载中'
              : playlistError
                ? '加载失败'
                : hasTrack
                  ? current.title
                  : '暂无曲目'}
          </span>
          <span className="block max-w-[8.5rem] truncate text-[10px] leading-tight text-white/40">
            {playlistLoading
              ? '正在获取播放列表'
              : playlistError
                ? '请稍后刷新重试'
                : hasTrack
                  ? current.artist || '未知歌手'
                  : '暂无歌手信息'}
          </span>
        </button>

        <div
          className={cn(
            'flex items-center gap-0.5 overflow-hidden transition-[max-width,opacity,margin] duration-300 ease-out',
            expanded ? 'ml-1 max-w-[14rem] border-l border-[color:var(--hairline)] pl-1 opacity-100' : 'ml-0 max-w-0 opacity-0',
          )}
        >
          <IconButton
            label="上一首"
            onClick={() => switchTrack(index - 1, playing)}
            disabled={playlistLoading || !hasTrack}
          >
            <PrevIcon />
          </IconButton>
          <IconButton label={playing ? '暂停' : '播放'} onClick={toggle} disabled={playlistLoading || !hasTrack}>
            {playing ? <PauseIcon /> : <PlayIcon />}
          </IconButton>
          <IconButton label="下一首" onClick={() => switchTrack(index + 1, playing)} disabled={playlistLoading || !hasTrack}>
            <NextIcon />
          </IconButton>
          <IconButton
            label={muted ? '取消静音' : '静音'}
            onClick={() => setMuted((value) => !value)}
            disabled={playlistLoading}
          >
            <VolumeIcon muted={muted} />
          </IconButton>
          <IconButton
            label={listOpen ? '收起列表' : '播放列表'}
            aria-expanded={listOpen}
            aria-controls="site-music-playlist"
            onClick={() => {
              setListOpen((value) => !value);
              setLyricsOpen(false);
            }}
            disabled={playlistLoading}
            className={cn(listOpen && 'bg-white/[0.08] text-[color:var(--accent-ink-strong)]')}
          >
            <ListIcon />
          </IconButton>
          <IconButton
            label={lyricsOpen ? '收起歌词' : '显示歌词'}
            aria-expanded={lyricsOpen}
            aria-controls="site-music-lyrics"
            onClick={() => {
              setLyricsOpen((value) => !value);
              setListOpen(false);
            }}
            disabled={playlistLoading || !hasTrack}
            className={cn(lyricsOpen && 'bg-white/[0.08] text-[color:var(--accent-ink-strong)]')}
          >
            <LyricsIcon />
          </IconButton>
          <IconButton
            label={MODE_LABEL[mode]}
            aria-label={`切换播放模式：${MODE_LABEL[mode]}，当前为循环播放`}
            onClick={cycleMode}
            disabled={playlistLoading}
            className={cn(mode !== 'list' && 'text-[color:var(--accent-ink-strong)]')}
          >
            <ModeLoopIcon mode={mode} />
          </IconButton>
        </div>

        <div
          className={cn(
            'pointer-events-none absolute bottom-0 h-px overflow-hidden rounded-full bg-[color:var(--hairline)] transition-[left,right,opacity] duration-300 ease-out',
            expanded ? 'left-3 right-3 opacity-100' : 'left-2 right-2 opacity-0',
          )}
        >
          <div
            className="h-full bg-gradient-to-r from-[#37eff9]/60 via-[#0091e4]/40 to-[#64c6f4]/60 transition-[width] duration-200"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      </div>
    </div>
  );
};
