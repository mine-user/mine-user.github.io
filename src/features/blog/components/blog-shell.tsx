import type { ReactNode } from 'react';

import { ScrollArea } from '@/components/ui/scroll-area';

import { BlogFooter } from './blog-footer';
import { BlogHeader } from './blog-header';

type IBlogShellProps = {
  children: ReactNode;
  active?: 'posts' | 'categories' | 'tags' | 'archives';
};

/**
 * 博客页外壳。
 *
 * 站点在桌面端把滚动交给内部 ScrollArea（html/body 是 overflow:hidden，
 * 见 styles/index.css），所以博客也必须是同一套滚动容器，否则长文页会直接截断。
 */
export function BlogShell({ children, active }: IBlogShellProps) {
  return (
    <ScrollArea className="blog-surface relative box-border flex h-full w-full min-w-0 flex-col overflow-x-hidden overflow-y-auto px-[max(var(--safe-left),var(--safe-right))] pb-[var(--safe-bottom)] pt-[var(--safe-top)]">
      <a href="#blog-main" className="skip-link">
        跳到主要内容
      </a>
      <BlogHeader active={active} />
      <div className="mx-auto flex min-h-full w-full max-w-6xl flex-1 flex-col px-5 pt-8 sm:px-8">
        <main id="blog-main" tabIndex={-1} className="flex-1 pb-16 outline-none">
          {children}
        </main>
        <BlogFooter />
      </div>
    </ScrollArea>
  );
}
