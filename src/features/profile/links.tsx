import React from 'react';

import type { IconComponent } from '@/components/icons';

import { buttonVariants } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

import { LINKS } from './links.config';
import { BasicsProps } from '@/components/ui/types';

import { cn } from '@/lib/utils';

type ILinksProps = BasicsProps & {
  onContactClick: () => void;
  onDonateClick: () => void;
};

/** 与 .intro-fade 的阶梯延迟配合：首个 100 ms，之后每个 +40 ms */
const STAGGER_BASE_MS = 100;
const STAGGER_STEP_MS = 40;

const itemStyle = (index: number): React.CSSProperties => ({
  animationDelay: `${STAGGER_BASE_MS + index * STAGGER_STEP_MS}ms`,
});

type ITriggerProps = {
  Icon: IconComponent;
  label: string;
  iconClassName?: string;
  style?: React.CSSProperties;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
};

const ActionTrigger: React.FC<ITriggerProps> = ({ Icon, label, iconClassName, style, onClick }) => (
  <button
    type="button"
    aria-label={label}
    aria-haspopup="dialog"
    style={style}
    className={cn(
      buttonVariants({ variant: 'ghost' }),
      'intro-fade group hover:!bg-accent/20 cursor-pointer text-base font-bold text-[#ecf6ff]/85 hover:text-white max-sm:px-2',
    )}
    onClick={onClick}
  >
    <Icon className={iconClassName ?? 'size-4 fill-[#ecf6ff] stroke-[#ecf6ff]/85'} />
    {label}
  </button>
);

/**
 * 首屏入口按铮：入场改为逐项 CSS 推进（原先用 motion variants 的
 * staggerChildren + delayChildren: 0.6，首屏元素因此要等水合后才可见）。
 */
export const Links: React.FC<ILinksProps> = ({ className, style, onContactClick, onDonateClick }) => (
  <div
    className={cn(
      'flex flex-wrap justify-center gap-x-4 gap-y-1 max-sm:w-full max-sm:max-w-[22rem] max-sm:px-2 max-sm:gap-x-1',
      className,
    )}
    style={style}
  >
    {LINKS.map(({ id, Icon, href, label }, i) => {
      if (id === 'contact') {
        return (
          <ActionTrigger
            key={i}
            Icon={Icon}
            label={label}
            style={itemStyle(i)}
            onClick={onContactClick}
          />
        );
      }

      if (id === 'donate') {
        return (
          <ActionTrigger
            key={i}
            Icon={Icon}
            label={label}
            iconClassName="size-4 text-[#ecf6ff]/85"
            style={itemStyle(i)}
            onClick={onDonateClick}
          />
        );
      }

      const className = cn(
        buttonVariants({ variant: 'ghost' }),
        'intro-fade group cursor-pointer text-base font-bold text-[#ecf6ff]/85 hover:!bg-accent/20 hover:text-white max-sm:px-2',
      );
      const icon = <Icon className="size-4 fill-[#ecf6ff] stroke-[#ecf6ff]/85" />;

      if (!href) {
        return (
          <Tooltip key={i}>
            <TooltipTrigger asChild>
              <span
                aria-disabled="true"
                style={itemStyle(i)}
                className={cn(
                  className,
                  'cursor-not-allowed opacity-45 hover:!bg-transparent',
                )}
              >
                {icon}
                {label}
              </span>
            </TooltipTrigger>
            <TooltipContent sideOffset={16}>链接尚未配置</TooltipContent>
          </Tooltip>
        );
      }

      return (
        <a
          key={i}
          href={href}
          target="_blank"
          style={itemStyle(i)}
          className={className}
          rel="noreferrer"
        >
          {icon}
          {label}
        </a>
      );
    })}
  </div>
);
