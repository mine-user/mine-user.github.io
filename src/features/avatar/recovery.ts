import { logger } from '@/lib/logger';

/**
 * 形象加载失败的自愈辅助。
 *
 * 形象是本站唯一的 WebGL 运行时：PixiJS + Cubism Core + 模型（moc3 / webp 纹理 /
 * motion3）要在首屏之后按需拉取。这几步里任何一步只要「卡住」而不是「报错」，
 * 页面就会一直转圈——真实设备（尤其是移动网络下的冷门边缘节点）上，单次请求
 * 拖到十几秒并不罕见。
 *
 * 这里只提供两件低成本的事：
 *   1. 把 SW 里已被缓存、但可能损坏或卡死的形象资源删掉，让下一次重试真正回源；
 *   2. 把失败原因统一记一条日志，必要时打一条 Clarity 事件，便于线上定位。
 */

/** SW 中带内容哈希的构建产物缓存（见 src/app/sw.ts 的 hashed-assets 规则） */
const HASHED_ASSET_CACHE_KEYWORD = 'hashed-assets';

/**
 * 只清形象链路上的资源：模型与纹理是 `/_next/static/media/character*` 下的哈希文件，
 * Cubism Core 是脚本，其余首屏 chunk 与字体一律不动，避免把首屏缓存一起清掉。
 */
const AVATAR_ASSET_MARKERS = [
  '/_next/static/media/character',
  '/live2dcubismcore',
  'character.moc3',
  'character.model3.json',
  'texture_00',
];

const matchesAvatarAsset = (url: string): boolean =>
  AVATAR_ASSET_MARKERS.some((marker) => url.includes(marker));

/**
 * 删除 SW 里缓存的形象资源。
 *
 * CacheFirst 命中后不会再发请求：一旦某次响应在传输中途被截断（弱网下遇到过），
 * 坏副本会一直留在用户机器上，表现就是「模型永远加载不出来，刷新也没用」。
 * 清理失败不影响流程，只降级为一条警告。
 */
export async function purgeAvatarAssetCache(): Promise<void> {
  if (typeof caches === 'undefined') return;

  try {
    const names = await caches.keys();
    const targets = names.filter((name) => name.includes(HASHED_ASSET_CACHE_KEYWORD));

    await Promise.all(
      targets.map(async (name) => {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        await Promise.all(
          requests
            .filter((request) => matchesAvatarAsset(request.url))
            .map((request) => cache.delete(request)),
        );
      }),
    );
  } catch (error) {
    logger.warn('[avatar] 清理形象资源缓存失败（已忽略）', error);
  }
}

type ClarityWindow = Window & { clarity?: (...args: unknown[]) => void };

/** 失败原因上报：控制台一条警告 + Clarity 自定义事件（未注入 Clarity 时静默） */
export function reportAvatarFailure(reason: string, detail?: unknown): void {
  logger.warn(`[avatar] ${reason}`, detail);

  try {
    const clarity = (window as ClarityWindow).clarity;
    clarity?.('event', `avatar_${reason}`);
  } catch {
    // 统计不可用不能影响形象加载
  }
}
