/**
 * 音乐胶囊曲库配置：
 * - local：随项目发布的本地音频、封面与歌词，由 tooling/music/import-local.ts 生成；
 * - jamendo：GitHub Actions 用官方 API 拉取允许流媒体播放的独立音乐，
 *   结果提交为 music-source/jamendo-playlist.json；曲目保留作者、详情页和许可链接。
 *
 * Jamendo Client ID 只在 Actions 服务端使用。
 */

export type MusicSource = 'local' | 'jamendo';

export interface MusicTrack {
  /** 曲目唯一 ID（本地由文件名生成，Jamendo 使用 jamendo-<track-id>），同时作为歌词映射键 */
  id: string;
  title: string;
  artist?: string;
  album?: string;
  /** 音频地址：本地为相对 /music/ 的路径，Jamendo 快照为绝对 HTTPS 地址 */
  audio?: string;
  /** 封面路径或绝对 URL；未设置时显示默认音符图标 */
  cover?: string;
  /** 音源标识，缺省视为本地曲目，兼容旧 playlist.json */
  source?: MusicSource;
  /** 官方详情页；音频不可用时作为兜底跳转 */
  pageUrl?: string;
  /** 第三方曲目许可链接（Jamendo 等），用于署名和许可展示 */
  licenseUrl?: string;
  /** 许可名称；缺失时由 licenseUrl 或来源生成兜底文案 */
  licenseName?: string;
  /** 时长（秒），仅用于展示 */
  duration?: number;
}

export const SITE_MUSIC = {
  /** 关闭后播放器不在页面渲染 */
  enabled: true,
  /** 本地曲库根路径（public/music 对应站点 /music） */
  baseUrl: '/music',
  /** 本地曲目清单文件名（导入脚本生成） */
  playlistFile: 'playlist.json',
  /** Jamendo 合法流媒体快照文件名（GitHub Actions 生成并提交） */
  jamendoPlaylistFile: 'jamendo-playlist.json',
  /** 歌词映射文件名（导入脚本生成） */
  lyricsFile: 'lyrics.json',
} as const;
