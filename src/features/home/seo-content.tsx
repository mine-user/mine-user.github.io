import React from 'react';

import { buttonVariants } from '@/components/ui/button';

import { SITE_AUTHOR_NAME, SITE_DESCRIPTION, SITE_SOCIAL_LINKS } from '@/config/site';
import { cn } from '@/lib/utils';

type IHomeSeoContentProps = {
  onContactClick: () => void;
};

const cardClass =
  'flex h-full flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-[0_18px_50px_-32px_rgba(0,0,0,0.9)] backdrop-blur-sm';

const linkClass =
  'mt-4 inline-flex w-fit items-center gap-1 text-sm font-bold text-sky-300 transition-colors hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300';

/**
 * 首屏下方的语义化介绍区。
 *
 * 这里不做隐藏关键词文本，也不虚构论文、奖项或机构经历；只承载页面真实存在的
 * 开源、音乐、技术实践与联系入口，帮助搜索引擎理解首页内容与站内导航。
 */
export const HomeSeoContent: React.FC<IHomeSeoContentProps> = ({ onContactClick }) => {
  const githubUrl = SITE_SOCIAL_LINKS.github;

  return (
    <section
      id="about"
      aria-labelledby="home-about-title"
      className="relative z-10 mx-auto w-full max-w-4xl px-5 pb-12 pt-2 text-left sm:px-8"
    >
      <div className="rounded-3xl border border-white/10 bg-black/20 p-6 shadow-[0_24px_80px_-48px_rgba(0,0,0,0.95)] backdrop-blur-md sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.32em] text-sky-300/75">
          About
        </p>
        <h2
          id="home-about-title"
          className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl"
        >
          关于{SITE_AUTHOR_NAME}
        </h2>
        <p className="mt-4 text-sm leading-7 text-white/72 sm:text-base sm:leading-8">
          {SITE_DESCRIPTION}
          这个站点也是我的数字作品入口，包含开源代码、可交互音乐播放器、PWA
          离线体验，以及部署、缓存、SEO、可访问性和浏览器能力适配等实践记录。
        </p>

        <div className="mt-7 grid gap-4 md:grid-cols-2">
          <article className={cardClass}>
            <h3 className="text-base font-bold text-white">开源项目</h3>
            <p className="mt-2 flex-1 text-sm leading-6 text-white/68">
              在 GitHub 维护个人站点、音乐静态快照、CI/CD、边缘缓存与前端工程化相关项目，
              并公开提交记录和实现过程。
            </p>
            {githubUrl && (
              <a
                href={githubUrl}
                target="_blank"
                rel="noreferrer"
                className={linkClass}
              >
                查看 GitHub 仓库
                <span aria-hidden="true">→</span>
              </a>
            )}
          </article>

          <article className={cardClass}>
            <h3 className="text-base font-bold text-white">音乐与离线体验</h3>
            <p className="mt-2 flex-1 text-sm leading-6 text-white/68">
              首屏播放器提供本地授权曲库与 Jamendo 独立音乐快照，歌词、播放列表和静态资源
              由工作流生成；PWA 支持安装、离线打开和更稳定的首屏加载。
            </p>
          </article>

          <article className={cardClass}>
            <h3 className="text-base font-bold text-white">技术实践</h3>
            <p className="mt-2 flex-1 text-sm leading-6 text-white/68">
              内容聚焦全栈 Web 开发、React/Next.js、TypeScript、静态导出、GitHub Actions、
              EdgeOne 缓存、搜索收录与无障碍改进。
            </p>
          </article>

          <article className={cardClass}>
            <h3 className="text-base font-bold text-white">联系与合作</h3>
            <p className="mt-2 flex-1 text-sm leading-6 text-white/68">
              可以通过首屏留言表单提交问题、建议或合作意向，也可以前往 GitHub
              查看项目并发起 Issue 或 Pull Request。
            </p>
            <button
              type="button"
              onClick={onContactClick}
              className={cn(
                buttonVariants({ variant: 'outline' }),
                'mt-4 w-fit border-white/20 bg-white/[0.04] text-sm text-white hover:bg-white/10 hover:text-white',
              )}
            >
              打开留言表单
            </button>
          </article>
        </div>
      </div>
    </section>
  );
};
