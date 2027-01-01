import Link from 'next/link';

import { SITE_AUTHOR_NAME, SITE_BASE_PATH, SITE_COPYRIGHT_START } from '@/config/site';

/**
 * 博客页脚。
 *
 * 不复用主页的 Footer：那块带打赏/留言/隐私入口的交互（client 组件），
 * 博客页只需要版权、许可与订阅入口。年份在构建期写入，避免水合前后的文本差异。
 */
export function BlogFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-auto pb-8 text-xs text-white/25">
      <div className="blog-hairline mb-5 h-px w-full" />
      <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
        <p>
          © {SITE_COPYRIGHT_START}–{year} {SITE_AUTHOR_NAME} · 文章以 AGPL-3.0 许可发布
        </p>
        <div className="flex items-center gap-4">
          <Link href={`${SITE_BASE_PATH}/blog/rss.xml`} className="transition-colors hover:text-white/70">
            RSS
          </Link>
          <Link href={`${SITE_BASE_PATH}/`} className="transition-colors hover:text-white/70">
            返回主页
          </Link>
        </div>
      </div>
    </footer>
  );
}
