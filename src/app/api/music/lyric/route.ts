import { NextResponse } from 'next/server';

import { getLyric, MUSIC_ID_RE, MusicApiError } from '@/features/music/server/netease-api';
import { jsonError } from '@/lib/http/api-response';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/** 拉取 LRC 歌词。结果在边缘缓存 24 小时。 */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id')?.trim();
  if (!id || !MUSIC_ID_RE.test(id)) {
    return jsonError(400, 'BAD_REQUEST', '缺少或非法的歌曲 id');
  }

  try {
    const lyric = await getLyric(id);
    return NextResponse.json(
      { lyric },
      {
        headers: {
          'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400',
        },
      },
    );
  } catch (error) {
    if (error instanceof MusicApiError) {
      logger.warn('[music] 歌词拉取失败', { code: error.code, message: error.message });
      return jsonError(502, error.code, error.message);
    }
    logger.error('[music] 歌词拉取异常', error);
    return jsonError(502, 'UPSTREAM_FAILED', '歌词加载失败');
  }
}
