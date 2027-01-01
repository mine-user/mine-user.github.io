import Link from 'next/link';

import { cn } from '@/lib/utils';

import { categoryHref, formatShortDate, postHref, tagHref } from '../lib/content';
import type { PostMeta } from '../lib/types';

/** 文章卡片：列表页与「相关推荐」共用；cover 缺省时只留一条渐变强调边 */
export function PostCard({ post, compact = false }: { post: PostMeta; compact?: boolean }) {
  return (
    <article className="blog-card group relative overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.02]">
      {/* 整卡可点：命中区域比只让标题可点更大，键盘仍由标题链接承担焦点 */}
      <div className="flex flex-col sm:flex-row">
        {post.cover ? (
          <div className={cn('relative overflow-hidden bg-[#1a1c22]', compact ? 'sm:w-36' : 'sm:w-52')}>
            {/* 封面统一按 16:10 裁切，避免不同尺寸封面把卡片高度拉得不齐 */}
            <img
              src={post.cover}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-44 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] sm:h-full sm:min-h-[9rem]"
            />
          </div>
        ) : null}

        <div className={cn('flex min-w-0 flex-1 flex-col gap-2.5', compact ? 'p-4' : 'p-5 sm:p-6')}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/40">
            {post.categories.map((name) => (
              <Link
                key={name}
                href={categoryHref(name)}
                className="rounded-full border border-[#0295e5]/30 bg-[#0295e5]/10 px-2 py-0.5 text-[11px] text-[#8fd0ff] transition-colors hover:border-[#0295e5]/60"
              >
                {name}
              </Link>
            ))}
            <time dateTime={post.date}>{formatShortDate(post.date)}</time>
            <span aria-hidden="true">·</span>
            <span>{post.readingTime} 分钟</span>
            {post.sticky > 0 && (
              <span className="rounded-full bg-[#37eff9]/12 px-2 py-0.5 text-[11px] text-[#7ff3f9]">
                置顶
              </span>
            )}
          </div>

          <h2 className={cn('font-bold leading-snug text-[#ecf6ff]', compact ? 'text-base' : 'text-lg sm:text-xl')}>
            <Link href={postHref(post.slug)} className="blog-card-title transition-colors">
              {/* 覆盖层让整卡可点，标题链接仍保留语义与跳转能力 */}
              {post.title}
              <span className="absolute inset-0" aria-hidden="true" />
            </Link>
          </h2>

          {post.description && (
            <p className={cn('text-sm leading-relaxed text-white/50', compact ? 'line-clamp-2' : 'line-clamp-2 sm:line-clamp-3')}>
              {post.description}
            </p>
          )}

          {post.tags.length > 0 && (
            <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
              {post.tags.slice(0, 4).map((tag) => (
                <Link
                  key={tag}
                  href={tagHref(tag)}
                  className="relative z-10 rounded-md px-1.5 py-0.5 text-[11px] text-white/35 transition-colors hover:bg-white/[0.06] hover:text-[#a5f3ff]"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
