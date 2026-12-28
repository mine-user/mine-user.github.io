import type { MusicTrack } from '@/config/site';

export type MusicControlAction =
  | 'play'
  | 'pause'
  | 'toggle'
  | 'next'
  | 'previous'
  | 'select';

export interface MusicControlCommand {
  action: MusicControlAction;
  /** 精确曲目 ID；select 时优先使用 */
  id?: string;
  /** 标题/歌手/专辑模糊查询；select 时使用 */
  query?: string;
  /** 列表下标；select 时可使用 */
  index?: number;
}

export interface MusicState {
  loading: boolean;
  error: boolean;
  playing: boolean;
  currentId: string;
  tracks: readonly MusicTrack[];
}

export type MusicCommandResult =
  | {
      ok: true;
      action: MusicControlAction;
      currentId: string;
      playing: boolean;
      selectedId?: string;
      externalPage?: string;
    }
  | {
      ok: false;
      error: string;
      action: MusicControlAction;
    };

type MusicCommandHandler = (
  command: MusicControlCommand,
) => MusicCommandResult | Promise<MusicCommandResult>;

let state: MusicState = {
  loading: true,
  error: false,
  playing: false,
  currentId: '',
  tracks: [],
};

let handler: MusicCommandHandler | null = null;

export const getMusicState = (): MusicState => state;

export const setMusicState = (next: Partial<MusicState>): void => {
  state = { ...state, ...next };
};

export const setMusicCommandHandler = (next: MusicCommandHandler | null): void => {
  handler = next;
};

export const sendMusicCommand = async (
  command: MusicControlCommand,
): Promise<MusicCommandResult> => {
  if (!handler) {
    return {
      ok: false,
      action: command.action,
      error: 'music-player-not-ready',
    };
  }

  return handler(command);
};
