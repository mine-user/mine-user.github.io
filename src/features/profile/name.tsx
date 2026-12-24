import React from 'react';

import { Separator } from '@/components/ui/separator';

import { BasicsProps } from '@/components/ui/types';

import { SITE_AUTHOR_NAME } from '@/config/site';
import { cn } from '@/lib/utils';

type INameProps = BasicsProps;

/** 首屏名字：入场用 CSS 关键帧，静态 HTML 里就是可见状态（原因见 styles/intro.css） */
export const Name: React.FC<INameProps> = ({ className, style }) => (
  <div className={cn('intro-fade-down intro-delay-1 flex h-[clamp(2.75rem,calc(var(--viewport-height)*0.07),3rem)] flex-col justify-center gap-2', className)} style={style}>
    <h1 className="profile-title font-playful !m-0 my-0 px-4 font-light text-white/90">
      <span className="inline-block -mr-[0.3em] tracking-[0.3em]">{SITE_AUTHOR_NAME}</span>
    </h1>
    <Separator className="profile-line !h-[3px] w-full rounded shadow" />
  </div>
);
