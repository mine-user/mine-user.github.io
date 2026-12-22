/**
 * 音乐胶囊本地曲库配置：只播放随项目发布的本地音频、封面与歌词，
 * 不请求任何三方音乐平台。曲库位于 public/music/，清单由导入脚本生成
 * （见 tooling/music/import-local.ts）。
 */

export interface MusicTrack {
  /** 曲目唯一 ID（导入脚本按文件名生成），同时作为歌词映射键 */
  id: string;
  title: string;
  artist?: string;
  album?: string;
  /** 本地音频路径，相对 /music/（如 audio/song.mp3） */
  audio: string;
  /** 本地封面路径，相对 /music/（如 covers/song.jpg），未设置时显示默认音符图标 */
  cover?: string;
}

export const SITE_MUSIC = {
  /** 关闭后播放器不在页面渲染 */
  enabled: true,
  /** 本地曲库根路径（public/music 对应站点 /music） */
  baseUrl: '/music',
  /** 曲目清单文件名（导入脚本生成） */
  playlistFile: 'playlist.json',
  /** 歌词映射文件名（导入脚本生成） */
  lyricsFile: 'lyrics.json',
} as const;
