'use client';

import { useEffect } from 'react';

import {
  getMusicState,
  sendMusicCommand,
  type MusicControlAction,
} from '@/features/music/music-control-bus';
import { getWebMcpContext } from './webmcp-context';

const MAX_QUERY_LENGTH = 100;
const MAX_SEARCH_LIMIT = 20;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

const normalizeLimit = (value: unknown): number => {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return 5;
  return Math.min(MAX_SEARCH_LIMIT, Math.max(1, Math.floor(number)));
};

const toTrackSummary = (track: ReturnType<typeof getMusicState>['tracks'][number]) => ({
  id: track.id,
  title: track.title,
  artist: track.artist ?? null,
  album: track.album ?? null,
  source: track.source ?? null,
  duration: typeof track.duration === 'number' ? track.duration : null,
  hasAudio: Boolean(track.audio),
  pageUrl: track.pageUrl ?? null,
  licenseUrl: track.licenseUrl ?? null,
});

const getCurrentPage = () => ({
  url: window.location.href,
  pathname: window.location.pathname,
  title: document.title,
  language: document.documentElement.lang || null,
  description:
    document.querySelector('meta[name="description"]')?.getAttribute('content') ?? null,
  heading: document.querySelector('h1')?.textContent?.trim() || null,
});

const navigateToPage = (input: unknown) => {
  if (!isRecord(input)) {
    throw new Error('input must be an object');
  }

  const rawPath = readString(input.path);
  if (!rawPath) {
    throw new Error('path is required');
  }
  if (rawPath.length > 2048) {
    throw new Error('path is too long');
  }

  let target: URL;
  try {
    target = new URL(rawPath, window.location.origin);
  } catch {
    throw new Error('path must be a valid same-origin URL or path');
  }

  if (target.origin !== window.location.origin) {
    throw new Error('only same-origin navigation is allowed');
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new Error('only http/https navigation is allowed');
  }

  window.location.assign(target.href);
  return { navigated: true, url: target.href };
};

const searchMusic = (input: unknown) => {
  const state = getMusicState();

  if (state.loading) {
    return { ok: false, status: 'loading', message: '音乐列表仍在加载，请稍后再试。' };
  }
  if (state.error) {
    return { ok: false, status: 'error', message: '音乐列表加载失败。' };
  }

  const query = isRecord(input) ? readString(input.query) : undefined;
  const limit = isRecord(input) ? normalizeLimit(input.limit) : 5;
  const keyword = query?.toLowerCase();

  const matches = state.tracks
    .filter((track) => {
      if (!keyword) return true;
      return [track.title, track.artist, track.album, track.id]
        .filter(Boolean)
        .some((field) => field?.toLowerCase().includes(keyword));
    })
    .slice(0, limit)
    .map(toTrackSummary);

  return {
    ok: true,
    total: state.tracks.length,
    count: matches.length,
    currentId: state.currentId || null,
    playing: state.playing,
    matches,
  };
};

const controlMusic = async (input: unknown) => {
  if (!isRecord(input)) {
    return { ok: false, error: 'input must be an object' };
  }

  const action = readString(input.action) as MusicControlAction | undefined;
  const allowedActions: MusicControlAction[] = [
    'play',
    'pause',
    'toggle',
    'next',
    'previous',
    'select',
  ];

  if (!action || !allowedActions.includes(action)) {
    return {
      ok: false,
      error: 'action must be one of play, pause, toggle, next, previous, select',
    };
  }

  const id = readString(input.id);
  const query = readString(input.query);
  const index =
    typeof input.index === 'number' && Number.isInteger(input.index) ? input.index : undefined;

  if (action === 'select' && !id && !query && index === undefined) {
    return {
      ok: false,
      error: 'select requires id, query, or index',
    };
  }
  if (query && query.length > MAX_QUERY_LENGTH) {
    return { ok: false, error: 'query is too long' };
  }

  return sendMusicCommand({ action, id, query, index });
};

const tools = [
  {
    name: 'get_current_page',
    title: '获取当前页面信息',
    description:
      '读取当前页面的 URL、标题、语言、描述和主标题。仅用于了解用户正在访问的页面，不修改页面状态。',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
    execute: () => JSON.stringify(getCurrentPage()),
  },
  {
    name: 'navigate_to_page',
    title: '在站内导航',
    description:
      '在当前站点内跳转到指定同源路径或锚点，例如 /。只允许同源 http/https 地址；不要用于外部网站或危险协议。',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: '站内路径、锚点或同源绝对 URL，例如 /。',
        },
      },
      required: ['path'],
    },
    annotations: { readOnlyHint: false, openWorldHint: false },
    execute: (input: unknown) => JSON.stringify(navigateToPage(input)),
  },
  {
    name: 'search_music',
    title: '搜索音乐列表',
    description:
      '按歌名、歌手、专辑或曲目 ID 搜索当前已加载的音乐快照。query 可省略以返回前若干首；默认最多返回 5 首。结果不包含临时音频直链。',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: '歌名、歌手、专辑或曲目 ID 的模糊关键词。',
        },
        limit: {
          type: 'number',
          minimum: 1,
          maximum: MAX_SEARCH_LIMIT,
          description: '返回数量上限，默认 5，最大 20。',
        },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    execute: (input: unknown) => JSON.stringify(searchMusic(input)),
  },
  {
    name: 'control_music',
    title: '控制音乐播放',
    description:
      '播放、暂停、切换上一首/下一首，或按 ID、关键词、列表下标选择曲目。选择没有可播放音频的曲目时，站点可能打开官方详情页。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['play', 'pause', 'toggle', 'next', 'previous', 'select'],
          description: '要执行的播放控制动作。',
        },
        id: { type: 'string', description: '精确曲目 ID，select 时优先使用。' },
        query: { type: 'string', description: '歌名、歌手、专辑或 ID 关键词，select 时使用。' },
        index: { type: 'number', description: '列表下标，select 时可使用。' },
      },
      required: ['action'],
    },
    annotations: { readOnlyHint: false, consequentialHint: false, openWorldHint: false },
    execute: async (input: unknown) => JSON.stringify(await controlMusic(input)),
  },
] as const;

export function WebMcpPageTools() {
  useEffect(() => {
    const context = getWebMcpContext();
    if (!context) return;

    const controller = new AbortController();
    const registrationPromise = Promise.allSettled(
      tools.map((tool) =>
        Promise.resolve(context.registerTool(tool, { signal: controller.signal })).catch(
          (error: unknown) => error,
        ),
      ),
    );

    // Chrome 160+ 可让 Agent 等待异步注册完成；旧浏览器没有该方法时忽略。
    context.waitForToolsUntil?.(registrationPromise);
    void registrationPromise;

    return () => controller.abort();
  }, []);

  return null;
}
