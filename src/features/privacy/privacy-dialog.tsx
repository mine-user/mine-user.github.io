'use client';

import React from 'react';

import { IconExternalLink, IconShieldCheck } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SITE_URL } from '@/config/site';

import { PRIVACY_UPDATED_AT, PrivacySections } from './content';

interface IPrivacyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 关闭后焦点回落的元素（页脚那个「隐私政策」链接） */
  getReturnFocusTarget?: () => HTMLElement | null;
}

/**
 * 首页页脚的「隐私政策」弹窗。
 *
 * 外壳与「打赏」「联系」两个弹窗完全一致：components/ui/dialog + .site-dialog-content，
 * 顶部一条渐变发丝线、正文在 .site-dialog-body 内滚动、底部一个「关闭」按钮。
 * 不引入新的尺寸变体或额外组件。
 */
export const PrivacyDialog: React.FC<IPrivacyDialogProps> = ({
  open,
  onOpenChange,
  getReturnFocusTarget,
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent
      overlayClassName="bg-[#07090c]/65 backdrop-blur-md"
      className="site-dialog-content rounded-2xl border-white/10 bg-[#14171c]/92 p-0 text-white shadow-[0_30px_80px_-24px_rgba(0,0,0,0.85)] outline-none backdrop-blur-xl"
      tabIndex={-1}
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        const content = event.currentTarget as HTMLElement | null;
        content?.focus({ preventScroll: true });
      }}
      onCloseAutoFocus={(event) => {
        // 弹窗是点链接触发的，没有 Radix Trigger 可回落，这里手动还给入口链接
        const target = getReturnFocusTarget?.();
        if (!target) return;
        event.preventDefault();
        target.focus({ preventScroll: true });
      }}
    >
      <div className="h-px w-full shrink-0 bg-gradient-to-r from-transparent via-[#0295e5]/50 to-transparent" />
      <div className="site-dialog-body privacy-dialog-body">
        <DialogHeader className="gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#0295e5]/25 bg-[#0295e5]/12 text-[#64c6f4] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              <IconShieldCheck className="size-[18px]" strokeWidth={1.75} />
            </span>
            <DialogTitle className="font-playful text-xl tracking-wide text-white/90">
              隐私政策
            </DialogTitle>
          </div>
          <DialogDescription className="flex flex-wrap items-center gap-1.5 text-[11px] tracking-wide text-white/45">
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 whitespace-nowrap">
              {SITE_URL.replace(/^https?:\/\//, '')}
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 whitespace-nowrap">
              最近更新 {PRIVACY_UPDATED_AT}
            </span>
          </DialogDescription>
        </DialogHeader>

        <PrivacySections headingAs="h3" variant="dialog" className="mt-5" />

        <div className="mt-5 flex items-center gap-1.5 border-t border-white/[0.07] pt-3 text-[11.5px] text-white/35">
          <IconExternalLink className="size-3.5 shrink-0" strokeWidth={1.75} />
          <span>
            也可以直接访问{' '}
            <a
              href="/privacy/"
              className="text-white/55 underline decoration-white/20 underline-offset-2 hover:text-[#64c6f4] hover:decoration-[#64c6f4]/50"
            >
              /privacy/
            </a>{' '}
            查看页面版说明。
          </span>
        </div>

        <DialogFooter className="mt-3">
          <Button
            type="button"
            variant="ghost"
            className="rounded-full border border-white/12 bg-white/[0.05] px-5 text-white/70 hover:border-white/20 hover:bg-white/10 hover:text-white"
            onClick={() => onOpenChange(false)}
          >
            关闭
          </Button>
        </DialogFooter>
      </div>
    </DialogContent>
  </Dialog>
);
