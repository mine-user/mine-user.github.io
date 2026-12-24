'use client';

import React, { lazy, Suspense, useState, useSyncExternalStore } from 'react';

import { LazyMotion, MotionConfig } from '@/vendor/motion/react/index.mjs';
import { Avatar } from '@/features/avatar/avatar';
import { AvatarEvent } from '@/features/avatar/events';
import { ScrollArea } from '@/components/ui/scroll-area';

import { Description } from '@/features/profile/description';
import { Links } from '@/features/profile/links';
import { Name } from '@/features/profile/name';
import { ProfileWrapper } from '@/features/profile/wrapper';

import { DetroitBackground } from './background';
import { Footer } from './footer';
import { Header } from './header';

import useEventEmitter from '@/hooks/use-event-emitter';
import { markSiteContentReady } from '@/lib/app-events';

// preload-skip 在水合前由同步脚本写入，之后不再变化。
const subscribeToPreloadSkip = () => () => {};
const getPreloadSkipSnapshot = () => document.documentElement.classList.contains('preload-skip');
const getPreloadSkipServerSnapshot = () => false;

const loadMotionFeatures = () => import('@/components/ui/motion-features').then((module) => module.default);
const ContactDialog = lazy(() =>
  import('@/features/contact/contact-dialog').then(({ ContactDialog: Component }) => ({
    default: Component,
  })),
);
const DonateDialog = lazy(() =>
  import('@/features/donate/donate-dialog').then(({ DonateDialog: Component }) => ({
    default: Component,
  })),
);

const Home: React.FC = () => {
  const preloadSkip = useSyncExternalStore(
    subscribeToPreloadSkip,
    getPreloadSkipSnapshot,
    getPreloadSkipServerSnapshot,
  );
  const [contactOpen, setContactOpen] = useState(false);
  const [donateOpen, setDonateOpen] = useState(false);

  const handleContactOpenChange = (open: boolean) => {
    setContactOpen(open);
  };

  const avatarEvent$ = useEventEmitter<AvatarEvent>();
  avatarEvent$.useSubscription((target) => {
    switch (target) {
      case AvatarEvent.FAILED: {
        markSiteContentReady();
        break;
      }
      case AvatarEvent.INIT: {
        markSiteContentReady();
        break;
      }
    }
  });

  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        <ScrollArea className="ui-transition relative flex h-full w-full min-w-0 flex-col overflow-x-hidden overflow-y-auto px-[max(var(--safe-left),var(--safe-right))] pt-[var(--safe-top)] pb-[var(--safe-bottom)] box-border">
          <Header />
          <main className="flex flex-1 flex-col">
            <DetroitBackground />
            <div className="home-stack my-auto flex w-full shrink-0 flex-col items-center gap-[clamp(0.75rem,calc(var(--viewport-height)*0.018),1rem)] py-4 text-center">
              <ProfileWrapper className="flex-center profile-reveal relative overflow-hidden">
                <Avatar event$={avatarEvent$} />
              </ProfileWrapper>
              <Name initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.2 } }} transition={{ duration: 0.2 }} />
              <div className="h-7"><Description instant={preloadSkip} /></div>
              <Links
                onContactClick={() => {
                  setContactOpen(true);
                }}
                onDonateClick={() => {
                  setDonateOpen(true);
                }}
              />
            </div>
          </main>
          <Footer />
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
      </MotionConfig>
    </LazyMotion>
  );
};

export default Home;
