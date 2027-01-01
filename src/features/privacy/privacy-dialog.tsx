'use client';

import React from 'react';

import { IconShieldCheck } from '@/components/icons';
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

import {
  PRIVACY_SECTION_TITLES,
  PRIVACY_UPDATED_AT,
  PrivacySections,
  privacySectionId,
} from './content';

interface IPrivacyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 关闭后焦点回落的元素（页脚那个「隐私政策」链接） */
  getReturnFocusTarget?: () => HTMLElement | null;
}

/** 目录项序号：01、02…… 纯装饰，读屏靠章节名 */
const padIndex = (index: number) => String(index + 1).padStart(2, '0');

/**
 * 首页页脚的「隐私政策」弹窗。
 *
 * 外壳仍是 components/ui/dialog + .site-dialog-content（与「打赏」「联系」一致），
 * 只额外挂一个 --wide 修饰类：
 * - 宽屏（≥64rem）左右分栏：左侧图标 + 标题 + 两枚 chip + 章节目录 + 关闭按钮，
 *   右侧独立滚动正文，正文更宽、不再是一条窄竖条；
 * - 窄屏回落到原来的单列竖版，整段正文一起滚动（除目录隐藏外与改造前一致）。
 */
export const PrivacyDialog: React.FC<IPrivacyDialogProps> = ({
  open,
  onOpenChange,
  getReturnFocusTarget,
}) => {
  // 用回调 ref：弹窗内容是 Radix 在 open 之后才挂载的，
  // 直接在 effect 里读 ref，会在首帧拿到 null 导致监听没挂上。
  const [mainEl, setMainEl] = React.useState<HTMLDivElement | null>(null);
  const [activeId, setActiveId] = React.useState(privacySectionId(0));

  /** 滚动时把左侧目录高亮到当前章节（只在分栏布局下有意义） */
  React.useEffect(() => {
    if (!open || !mainEl) return;

    const sections = Array.from(
      mainEl.querySelectorAll<HTMLElement>('[data-privacy-section]'),
    );
    if (!sections.length) return;

    let frame = 0;
    const sync = () => {
      frame = 0;
      const base = mainEl.getBoundingClientRect().top;
      const atBottom =
        mainEl.scrollTop >= mainEl.scrollHeight - mainEl.clientHeight - 2;
      let current = sections[0];
      for (const section of sections) {
        if (section.getBoundingClientRect().top - base <= 28) {
          current = section;
        }
      }
      if (atBottom) current = sections[sections.length - 1];
      setActiveId(current.id);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };

    sync();
    mainEl.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      mainEl.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [open, mainEl]);

  const jumpTo = (id: string) => {
    if (!mainEl) return;
    const target = mainEl.querySelector<HTMLElement>(`#${id}`);
    if (!target) return;
    const offset =
      mainEl.scrollTop +
      target.getBoundingClientRect().top -
      mainEl.getBoundingClientRect().top -
      4;
    mainEl.scrollTo({ top: Math.max(0, offset), behavior: 'smooth' });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-[#07090c]/65 backdrop-blur-md"
        className="site-dialog-content site-dialog-content--wide privacy-dialog rounded-2xl border-white/10 bg-[#14171c]/92 p-0 text-white shadow-[0_30px_80px_-24px_rgba(0,0,0,0.85)] outline-none backdrop-blur-xl"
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
          <div className="privacy-dialog-layout">
            <div className="privacy-dialog-aside">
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

              {/* 只在分栏布局里显示，窄屏整段正文一起滚，不需要目录 */}
              <nav className="privacy-dialog-nav" aria-label="政策章节">
                <p className="privacy-dialog-nav-title">
                  目录 · 共 {PRIVACY_SECTION_TITLES.length} 节
                </p>
                {PRIVACY_SECTION_TITLES.map((title, index) => {
                  const id = privacySectionId(index);
                  return (
                    <button
                      key={id}
                      type="button"
                      className="privacy-dialog-nav-item"
                      data-active={activeId === id}
                      aria-current={activeId === id ? 'true' : undefined}
                      onClick={() => jumpTo(id)}
                    >
                      <span aria-hidden className="privacy-dialog-nav-index">
                        {padIndex(index)}
                      </span>
                      <span className="min-w-0">{title}</span>
                    </button>
                  );
                })}
              </nav>

              <DialogFooter className="privacy-dialog-footer mt-5 border-t border-white/[0.07] pt-3">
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

            <div ref={setMainEl} className="privacy-dialog-main">
              <PrivacySections headingAs="h3" />
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
