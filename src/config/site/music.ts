/** 音乐胶囊在线歌单配置：项目内直连网易云音乐，曲目由服务端按需拉取，浏览器直连 CDN 播放。 */

export interface MusicTrack {
  /** 网易云音乐歌曲 ID（纯数字），用于拉取播放链接与歌词 */
  id: string;
  title: string;
  artist?: string;
  album?: string;
  /** 封面直链（网易云图床），未设置时显示默认音符图标 */
  cover?: string;
  /**
   * 付费类型：来源歌曲 fee 字段。
   * 'vip' = 需会员才能播放（fee 为 1 付费 / 4 购买专辑），'free' = 免费。
   * 读不到该字段时保守归为 free，避免误标会员。
   */
  fee?: 'vip' | 'free';
}

/** 播放音质等级（对应网易云 `/song/url/v1` 的 level 参数，受账号会员权益限制） */
export type MusicQuality = 'standard' | 'higher' | 'exhigh' | 'lossless' | 'hires';

export const SITE_MUSIC = {
  /** 关闭后播放器不在页面渲染，/api/music/* 也会返回 404 */
  enabled: true,
  /** 网易云音乐歌单 ID（纯数字）：在歌单页 URL 的 id 参数中获取，请替换为你的歌单 */
  playlistId: '577991289',
  /** 音质：standard / higher / exhigh / lossless / hires（非会员会回落到可用音质） */
  quality: 'exhigh',
} as const;
