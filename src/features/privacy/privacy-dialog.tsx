'use client';

import React from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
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
 * 和「联系」「打赏」两个弹窗共用同一套 .site-dialog-* 外壳：宽度按视口留边、
 * 高度随 --app-height 收缩、正文在 .site-dialog-body 内滚动。
 * 正文本身来自 features/privacy/content，与 /privacy/ 页面同一份数据。
 */
export const PrivacyDialog: React.FC<IPrivacyDialogProps> = ({
  open,
  onOpenChange,
  getReturnFocusTarget,
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent
      overlayClassName="bg-[#07090c]/65 backdrop-blur-md"
      className="site-dialog-content site-dialog-content--wide rounded-2xl border-white/10 bg-[#14171c]/92 p-0 text-white shadow-[0_30px_80px_-24px_rgba(0,0,0,0.85)] outline-none backdrop-blur-xl"
      tabIndex={-1}
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        const content = event.currentTarget as HTMLElement | null;
        content?.focus({ preventScroll: true });
      }}
      onCloseAutoFocus={(event) => {
        // 弹窗是点按钮挂载的，没有 Radix 的 Trigger 可回落，这里手动还给入口链接
        const target = getReturnFocusTarget?.();
        if (!target) return;
        event.preventDefault();
        target.focus({ preventScroll: true });
      }}
    >
      <div className="h-px w-full shrink-0 bg-gradient-to-r from-transparent via-[#0295e5]/50 to-transparent" />
      <div className="site-dialog-body">
        <div className="pr-8">
          <DialogTitle className="font-playful text-xl tracking-wide text-white/90">
            隐私政策
          </DialogTitle>
          <DialogDescription className="mt-1.5 text-xs text-white/45">
            适用于 {SITE_URL}，最近更新：{PRIVACY_UPDATED_AT}
          </DialogDescription>
        </div>

        <PrivacySections headingAs="h3" className="mt-5" />

        <p className="mt-6 border-t border-white/10 pt-4 text-xs leading-6 text-white/35">
          也可以直接访问
          <a href="/privacy/" className="ml-1 text-[#0295e5] hover:underline">
            /privacy/
          </a>
          查看完整页面版说明。
        </p>
      </div>
    </DialogContent>
  </Dialog>
);
