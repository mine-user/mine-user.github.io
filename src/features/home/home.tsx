'use client';

import React, { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { LazyMotion, MotionConfig } from '@/vendor/motion/react/index.mjs';
import { Avatar } from '@/features/avatar/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';

import { Description } from '@/features/profile/description';
import { Links } from '@/features/profile/links';
import { Name } from '@/features/profile/name';
import { ProfileWrapper } from '@/features/profile/wrapper';

import { DetroitBackground } from './background';
import { Footer } from './footer';
import { Header } from './header';

// preload-skip 在水合前由同步脚本写入，之后不再变化。
const subscribeToPreloadSkip = () => () => {};
const getPreloadSkipSnapshot = () => document.documentElement.classList.contains('preload-skip');
const getPreloadSkipServerSnapshot = () => false;

const loadMotionFeatures = () => import('@/components/ui/motion-features').then((module) => module.default);
const loadContactDialog = () =>
  import('@/features/contact/contact-dialog').then(({ ContactDialog: Component }) => ({
    default: Component,
  }));
const loadDonateDialog = () =>
  import('@/features/donate/donate-dialog').then(({ DonateDialog: Component }) => ({
    default: Component,
  }));
const loadPrivacyDialog = () =>
  import('@/features/privacy/privacy-dialog').then(({ PrivacyDialog: Component }) => ({
    default: Component,
  }));
const ContactDialog = lazy(loadContactDialog);
const DonateDialog = lazy(loadDonateDialog);
const PrivacyDialog = lazy(loadPrivacyDialog);

const Home: React.FC = () => {
  const preloadSkip = useSyncExternalStore(
    subscribeToPreloadSkip,
    getPreloadSkipSnapshot,
    getPreloadSkipServerSnapshot,
  );
  const [contactOpen, setContactOpen] = useState(false);
  const [donateOpen, setDonateOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  // 弹窗关闭后把焦点还给页脚那个链接，键盘用户不会掉回文档开头
  const privacyTriggerRef = useRef<HTMLElement | null>(null);

  const handleContactOpenChange = (open: boolean) => {
    setContactOpen(open);
  };

  // 弹窗是点击后才动态加载的独立 chunk；首屏空闲时提前取模块，
  // 避免用户点击后再等网络和 React Hook Form/Zod 初始化。
  useEffect(() => {
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    if (connection?.saveData) return;

    let cancelled = false;
    const prefetch = () => {
      if (cancelled) return;
      void loadContactDialog();
      void loadDonateDialog();
      void loadPrivacyDialog();
    };

    const idleId =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(prefetch, { timeout: 3000 })
        : undefined;
    const timer =
      idleId === undefined ? window.setTimeout(prefetch, 1500) : undefined;

    return () => {
      cancelled = true;
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        <ScrollArea className="ui-transition relative flex h-full w-full min-w-0 flex-col overflow-x-hidden overflow-y-auto px-[max(var(--safe-left),var(--safe-right))] pt-[var(--safe-top)] pb-[var(--safe-bottom)] box-border">
          {/* 键盘/读屏用户的第一站：跳过页头时钟直达 main（样式见 styles/index.css） */}
          <a href="#main-content" className="skip-link">
            跳到主要内容
          </a>
          <Header />
          <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
            <DetroitBackground />
            <div className="home-stack my-auto flex w-full shrink-0 flex-col items-center gap-[clamp(0.75rem,calc(var(--viewport-height)*0.018),1rem)] py-4 text-center">
              <ProfileWrapper className="flex-center profile-reveal relative overflow-hidden">
                <Avatar />
              </ProfileWrapper>
              {/* 入场动画已全部改成 CSS 关键帧（见 styles/intro.css）：
                  以前用 motion 的 initial/animate，会把 opacity:0 写进静态 HTML，
                  首屏内容必须等水合才可见，LCP 的「元素渲染延迟」就是这么来的。 */}
              <Name />
              <div className="h-7"><Description instant={preloadSkip} /></div>
              {/* 首屏入口是站点里唯一的导航组：包成 <nav> 让读屏与解析工具能识别
                  navigation 地标（外观完全由 Links 自己的 flex 样式决定，不受影响）。 */}
              <nav aria-label="站点入口" className="flex w-full justify-center">
                <Links
                  onContactClick={() => {
                    setContactOpen(true);
                  }}
                  onDonateClick={() => {
                    setDonateOpen(true);
                  }}
                />
              </nav>
            </div>
          </main>
          <Footer
            onOpenPrivacy={(trigger) => {
              privacyTriggerRef.current = trigger;
              setPrivacyOpen(true);
            }}
          />
        </ScrollArea>
        {contactOpen && (
          <Suspense fallback={null}>
            <ContactDialog
              open={contactOpen}
              onOpenChange={handleContactOpenChange}
            />
          </Suspense>
        )}
        {donateOpen && (
          <Suspense fallback={null}>
            <DonateDialog
              open={donateOpen}
              onOpenChange={(open) => {
                setDonateOpen(open);
              }}
            />
          </Suspense>
        )}
        {privacyOpen && (
          <Suspense fallback={null}>
            <PrivacyDialog
              open={privacyOpen}
              onOpenChange={(open) => {
                setPrivacyOpen(open);
              }}
              getReturnFocusTarget={() => privacyTriggerRef.current}
            />
          </Suspense>
        )}
      </MotionConfig>
    </LazyMotion>
  );
};

export default Home;
