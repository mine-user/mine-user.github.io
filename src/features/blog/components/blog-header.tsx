import Link from 'next/link';

import { SITE_AUTHOR_NAME, SITE_BASE_PATH } from '@/config/site';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/blog/', label: '文章', key: 'posts' },
  { href: '/blog/categories/', label: '分类', key: 'categories' },
  { href: '/blog/tags/', label: '标签', key: 'tags' },
  { href: '/blog/archives/', label: '归档', key: 'archives' },
] as const;

type IBlogHeaderProps = {
  /** 当前页面对应的导航项，用于 aria-current 与高亮 */
  active?: (typeof NAV)[number]['key'];
};

/**
 * 博客页头。
 *
 * 与主页的「时钟页头」不同：这里需要导航，因此单独实现，不复用 home/header.tsx
 * （那一块是为单页主页定制的拖动区 + 实时时钟，塞进长文页面只会分散注意力）。
 */
export function BlogHeader({ active }: IBlogHeaderProps) {
  return (
    <header className="sticky top-0 z-30 w-full border-b border-white/[0.06] bg-[#15161a]/72 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link
          href={`${SITE_BASE_PATH}/`}
          className="group flex min-w-0 items-center gap-2 text-sm text-white/55 transition-colors hover:text-white"
        >
          <span aria-hidden="true" className="text-base leading-none">←</span>
          <span className="truncate">{SITE_AUTHOR_NAME}</span>
        </Link>

        <nav aria-label="博客导航" className="flex items-center gap-1 overflow-x-auto">
          {NAV.map((item) => (
            <Link
              key={item.key}
              href={`${SITE_BASE_PATH}${item.href}`}
              aria-current={active === item.key ? 'page' : undefined}
              className={cn(
                'shrink-0 rounded-full px-3 py-1.5 text-sm transition-colors',
                active === item.key
                  ? 'bg-white/[0.08] text-[#a5f3ff]'
                  : 'text-white/60 hover:bg-white/[0.05] hover:text-white',
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
