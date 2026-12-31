import React, { useEffect, useState } from 'react';

import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

import { BasicsProps } from '@/components/ui/types';

import { cn } from '@/lib/utils';
import {
  ICP_LINK,
  ICP_NUMBER,
  SITE_AUTHOR_NAME,
  SITE_COPYRIGHT_START,
  SITE_JOB_TITLE_EN,
} from '@/config/site';
import Link from 'next/link';

/** 构建期注入的年份（next.config 的 env），保证服务端文本与客户端首帧一致 */
const BUILD_YEAR = Number(process.env.NEXT_PUBLIC_BUILD_YEAR) || new Date().getFullYear();

type IFooterProps = BasicsProps & {
  /** 打开隐私政策弹窗（带上触发元素，关闭后焦点回落到它）；不传时链接照常跳到 /privacy/ */
  onOpenPrivacy?: (trigger: HTMLElement) => void;
};

/**
 * 页脚入场：用 CSS 关键帧（intro-fade / intro-delay-*），不用 motion。
 *
 * 版权行是首屏面积最大的文本块，也是 PageSpeed 报的 LCP 元素。
 * 原先用 motion 的 initial opacity:0 + delay 1.0~1.2s，把 opacity:0 写进了静态 HTML，
 * 元素必须等水合 + 1.2 s 才可见，LCP 里就变成 2,240 ms 的「元素渲染延迟」。
 * 改用 CSS 后，动画在首帧就开始计时，不再依赖 JS。
 */
export const Footer: React.FC<IFooterProps> = ({ className, style, onOpenPrivacy }) => {
  const [year, setYear] = useState(BUILD_YEAR);

  // 站点常年不重建也不会把版权年份停在构建年：挂载后换成真实当前年
  useEffect(() => {
    const current = new Date().getFullYear();
    setYear((previous) => (previous === current ? previous : current));
  }, []);

  return (
    <footer className={cn('footer font-playful flex h-16 shrink-0 items-center gap-4 pl-[var(--desktop-edge-inset)] max-sm:h-auto max-sm:min-h-16 max-sm:w-full max-sm:flex-col max-sm:items-center max-sm:gap-3 max-sm:pt-6 max-sm:pb-4 max-sm:pl-0', className)} style={style}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="footer-credit intro-fade intro-delay-2 flex h-7 shrink-0 items-center justify-center gap-1 select-none sm:h-auto sm:flex-col sm:items-start sm:justify-start sm:gap-0.5">
            <span className="footer-credit-label font-playful text-[15px] leading-tight tracking-[0.04em] whitespace-nowrap text-white/40 transition-colors duration-300 max-sm:hidden sm:text-xs">
              Drawn by
            </span>
            <span className="footer-credit-brand font-playful text-[15px] leading-tight tracking-[0.04em] whitespace-nowrap text-white/55 transition-colors duration-300 sm:text-xs">
              NAVILAB
            </span>
          </div>
        </TooltipTrigger>
        <TooltipContent sideOffset={12}>由 NAVILAB 绘制</TooltipContent>
      </Tooltip>

      <div className="intro-fade intro-delay-3 max-sm:!hidden">
        <Separator orientation="vertical" className="!h-8 bg-[color:var(--hairline)]" />
      </div>
      <div className="intro-fade intro-delay-4 max-sm:w-full max-sm:px-[clamp(0.75rem,4vw,1.5rem)] sm:translate-y-1">
        <Separator className="footer-line mb-0.5 h-[3px] rounded bg-transparent max-sm:my-1" />
        <div className="footer-text font-playful flex gap-1 space-x-1 text-[13px] select-none max-sm:w-full max-sm:flex-col max-sm:items-center max-sm:gap-2 max-sm:pb-0 max-sm:text-center [&_a]:cursor-pointer [&_a]:font-bold [&_a]:text-[color:var(--text-footer-link-color)] [&_a]:transition-colors [&_a]:duration-300 [&_p]:text-[color:var(--text-footer-color)] [&_p]:transition-colors [&_p]:duration-300">
          <p className="max-sm:max-w-full max-sm:text-center">
            Copyright{' '}
            {/* 版权符号不进品牌字体：Douyin Sans 按 unicode-range 切成两片，
                「文案片」的 U+00A9 覆盖为空，写成 &copy; 会让浏览器为了一个字符
                去下 712.77 KiB 的「其余片」——那片正好压在首屏关键路径上。
                改用系统字体只渲染这一个符号，其余文字继续用品牌字体。 */}
            <span className="[font-family:system-ui,sans-serif]">&copy;</span>{' '}
            {SITE_COPYRIGHT_START} -{' '}
            {/* 年份用的是「构建年 → 挂载后换成真实当前年」两步：
                HTML 里的年份是构建期写死的，跨年之后客户端直接算当前年就会和它不一致，
                触发 React #418（hydration 文本不一致）。所以首次渲染取构建年（构建期
                注入，服务端与客户端一致），挂载后再补一次当前年。 */}
            <span>{year}</span>
            <Tooltip>
              <TooltipTrigger asChild>
                <Link href="/" className="mx-1">
                   {SITE_AUTHOR_NAME}
                </Link>
              </TooltipTrigger>
              <TooltipContent sideOffset={16}>🙃 {SITE_JOB_TITLE_EN}</TooltipContent>
            </Tooltip>
            All rights reserved.
          </p>
          <p className="max-sm:hidden">/</p>
          {/* 正常点击开弹窗，避免离开首页；修饰键点击 / 中键 / 右键仍走真实页面，
              无 JS 时也还是 <Link> 到 /privacy/，搜索引擎同样能读到这个链接。 */}
          <Link
            href="/privacy"
            // 首页不再跳这一页，没必要预取它的路由与 CSS（否则控制台会报 preload 未使用）
            prefetch={false}
            onClick={(event) => {
              if (!onOpenPrivacy) return;
              if (event.defaultPrevented) return;
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              if (typeof event.button === 'number' && event.button !== 0) return;
              event.preventDefault();
              onOpenPrivacy(event.currentTarget);
            }}
          >
            隐私政策
          </Link>
          {ICP_NUMBER && <p className="max-sm:hidden">/</p>}
          {ICP_NUMBER && (
            <Tooltip>
              <TooltipTrigger asChild>
                <a href={ICP_LINK} target="_blank" rel="noopener noreferrer">
                  {ICP_NUMBER}
                </a>
              </TooltipTrigger>
              <TooltipContent sideOffset={16}>工信部 ICP 备案</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>
    </footer>
  );
};
