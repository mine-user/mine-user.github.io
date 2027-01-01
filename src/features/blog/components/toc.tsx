import type { TocItem } from '../lib/types';

type ITocProps = {
  items: TocItem[];
  className?: string;
};

/**
 * 文章目录。
 *
 * 纯静态锚点：不监听滚动做高亮。理由是长文页的滚动容器是内部 ScrollArea，
 * 做高亮要额外挂 observer 与客户端脚本，收益（一处高亮）抵不上首屏成本。
 */
export function Toc({ items, className }: ITocProps) {
  if (items.length === 0) return null;
  return (
    <nav aria-label="文章目录" className={className}>
      <p className="mb-3 text-xs font-bold tracking-wider text-white/35">目录</p>
      <ul className="space-y-1.5 border-l border-white/[0.08] pl-3 text-sm">
        {items.map((item) => (
          <li key={item.id} className={item.depth === 3 ? 'pl-3' : undefined}>
            <a
              href={`#${item.id}`}
              className="block py-0.5 text-white/45 transition-colors hover:text-[#a5f3ff]"
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
