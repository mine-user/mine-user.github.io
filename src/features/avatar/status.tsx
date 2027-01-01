'use client';

import React from 'react';

import { Button } from '@/components/ui/button';

import { cn } from '@/lib/utils';

import { Loading } from './loading';

type IAvatarStatusProps = {
  failed?: boolean;
  /** 失败态提供就地重试：形象链路卡在「请求迟迟不返回」时，重刷整页代价太大 */
  onRetry?: () => void;
};

/**
 * 形象区域占位与失败态。
 *
 * 失败态不再只写一句「请刷新重试」：移动端用户刷新整页要重走首屏与统计，
 * 而且旧页面还在缓存里时刷新往往拿回同一份坏状态。这里给一个就地重试按钮。
 */
export const AvatarStatus: React.FC<IAvatarStatusProps> = ({ failed = false, onRetry }) => (
  <div
    className="flex size-full flex-col items-center justify-center gap-3 bg-[#101722] px-4 text-center"
    role="status"
    aria-live="polite"
  >
    {failed ? (
      <>
        <span className="text-xs tracking-wide text-white/45">虚拟形象暂未加载</span>
        {onRetry ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className={cn(
              'h-7 rounded-full border-white/15 bg-white/5 px-3 text-xs font-normal text-white/75',
              'hover:border-white/25 hover:bg-white/10 hover:text-white/90',
            )}
          >
            点击重试
          </Button>
        ) : null}
      </>
    ) : (
      <>
        <Loading className="size-16 border-4" insideClassName="border-[3px]" />
        <span className="text-xs tracking-wide text-white/45">虚拟形象加载中</span>
      </>
    )}
  </div>
);
