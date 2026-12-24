'use client';

import React, { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { AnimatePresence } from '@/vendor/motion/react/index.mjs';
import * as m from '@/vendor/motion/react-m/index.mjs';
import cubismCoreUrl from '@/vendor/live2d/assets/live2dcubismcore.min.js?url';

import { Loading } from './loading';

import { BasicsProps } from '@/components/ui/types';

import useEventEmitter, { EventEmitter } from '@/hooks/use-event-emitter';
import useExternal from '@/hooks/use-external';
import { PAGE_RESTORE_EVENT, markSiteContentReady } from '@/lib/app-events';

import { AvatarEvent } from './events';

const AvatarCore = lazy(() => import('./avatar-core.tsx'));

/** 首次初始化超时：资源异常时保留完整轮廓，避免无限转圈 */
const INIT_TIMEOUT_MS = 8000;

/** 后台恢复后初始化超时：超时就退回静态形象，避免 WebGL context 未恢复时一直转圈 */
const RESTORE_INIT_TIMEOUT_MS = 8000;

/** context 丢失后的恢复超时：浏览器迟迟不给 restored 事件时同样退回静态形象 */
const CONTEXT_LOST_FALLBACK_MS = 5000;

/** load 迟迟不来（某个资源卡住）时的兜底：宁可晚一点起，也不要卡在首屏测量窗口里 */
const ARM_START_FALLBACK_MS = 12000;

/** 主线程一直忙时，空闲回调最多再等 5 秒 */
const ARM_IDLE_TIMEOUT_MS = 5000;

/**
 * 形象是渐进增强，既不进首屏关键路径，也不在首屏洪峰里起跑：
 *
 *   - 正常：load → 两帧 rAF（等首屏绘制落地）→ requestIdleCallback 真正空闲才取资源；
 *   - 用户一有交互就立即开始（说明首屏已经可用，不必再等空闲）；
 *   - 只有 load 迟迟不来（某个资源卡住）才由 12s 兜底强起。
 *
 * 早先这里有一条 2.5s 的硬兜底，等于在 hydration 刚结束、主线程最忙的时候
 * 强行拉 pixi + Live2D 进场。PageSpeed「缩短 JavaScript 执行用时」里那条
 * 317 KB / 1.2s 脚本评估时间的 chunk 就是它，整段都落在测量窗口内。
 */
const useArmAvatar = (): boolean => {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    let settled = false;
    let rafA = 0;
    let rafB = 0;
    let idleHandle = 0;
    let idleTimer = 0;
    let startTimer = 0;

    const arm = () => {
      if (settled) return;
      settled = true;
      setArmed(true);
    };

    const schedule = () => {
      if (settled) return;
      rafA = window.requestAnimationFrame(() => {
        rafB = window.requestAnimationFrame(() => {
          if (typeof window.requestIdleCallback === 'function') {
            idleHandle = window.requestIdleCallback(arm, { timeout: ARM_IDLE_TIMEOUT_MS });
          } else {
            idleTimer = window.setTimeout(arm, 0);
          }
        });
      });
    };

    const onLoad = () => schedule();
    if (document.readyState === 'complete') {
      schedule();
    } else {
      window.addEventListener('load', onLoad, { once: true });
    }

    // 用户一动就说明首屏已经可用：不必再等整页空闲，也不必等 load 兜底
    const onIntent = () => arm();
    const INTENT_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const;
    for (const type of INTENT_EVENTS) {
      window.addEventListener(type, onIntent, { once: true, passive: true });
    }

    startTimer = window.setTimeout(arm, ARM_START_FALLBACK_MS);

    return () => {
      window.removeEventListener('load', onLoad);
      for (const type of INTENT_EVENTS) {
        window.removeEventListener(type, onIntent);
      }
      window.cancelAnimationFrame(rafA);
      window.cancelAnimationFrame(rafB);
      if (idleHandle) window.cancelIdleCallback(idleHandle);
      window.clearTimeout(idleTimer);
      window.clearTimeout(startTimer);
    };
  }, []);

  return armed;
};

type IAvatarProps = BasicsProps & {
  event$?: EventEmitter<AvatarEvent>;
};

let detectedWebGLSupport: boolean | undefined;

const detectWebGL = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (detectedWebGLSupport !== undefined) return detectedWebGLSupport;
  try {
    const canvas = document.createElement('canvas');
    detectedWebGLSupport = Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')),
    );
  } catch {
    detectedWebGLSupport = false;
  }
  return detectedWebGLSupport;
};

const AvatarStatus = ({ failed = false }: { failed?: boolean }) => (
  <div
    className="flex size-full flex-col items-center justify-center gap-3 bg-[#101722] text-center"
    role="status"
    aria-live="polite"
  >
    <Loading className="size-16 border-4" insideClassName="border-[3px]" />
    <span className="px-3 text-xs tracking-wide text-white/45">
      {failed ? '虚拟形象暂未加载，请刷新重试' : '虚拟形象加载中'}
    </span>
  </div>
);

type WebGLSupport = 'checking' | 'supported' | 'unsupported';

const subscribeToWebGLSupport = () => () => {};
const getWebGLSupport = (): WebGLSupport => (detectWebGL() ? 'supported' : 'unsupported');
const getServerWebGLSupport = (): WebGLSupport => 'checking';

export const Avatar: React.FC<IAvatarProps> = ({ event$ }) => {
  const webglSupport = useSyncExternalStore(
    subscribeToWebGLSupport,
    getWebGLSupport,
    getServerWebGLSupport,
  );
  const [failed, setFailed] = useState(false);
  const [init, setInit] = useState(false);
  const initRef = useRef(false);
  const setInitState = React.useCallback((ready: boolean) => {
    initRef.current = ready;
    setInit(ready);
  }, []);

  const armed = useArmAvatar();
  const active = armed && webglSupport === 'supported';
  const cubismSDKStatus = useExternal(
    active ? cubismCoreUrl : undefined,
    {
      js: {
        async: true,
      },
    },
  );

  useEffect(() => {
    if (webglSupport === 'unsupported' || failed || cubismSDKStatus === 'error') {
      markSiteContentReady();
    }
  }, [webglSupport, failed, cubismSDKStatus]);

  useEffect(() => {
    if (!active || failed || init) return;
    const timer = window.setTimeout(() => {
      if (initRef.current) return;
      setFailed(true);
      event$?.emit(AvatarEvent.FAILED);
    }, INIT_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [active, failed, init, event$]);

  const [instanceKey, setInstanceKey] = useState(0);
  const contextLostTimerRef = useRef<number | undefined>(undefined);
  const clearContextLostTimer = React.useCallback(() => {
    if (contextLostTimerRef.current !== undefined) {
      window.clearTimeout(contextLostTimerRef.current);
      contextLostTimerRef.current = undefined;
    }
  }, []);
  const restart = React.useCallback(() => {
    clearContextLostTimer();
    setInitState(false);
    setFailed(false);
    setInstanceKey((current) => current + 1);
    event$?.emit(AvatarEvent.LOADING);
  }, [clearContextLostTimer, event$, setInitState]);

  useEffect(() => () => clearContextLostTimer(), [clearContextLostTimer]);

  // 后台恢复只认协调器的统一信号；restart 后加超时兜底，
  // 若 WebGL context 长时间后台丢失、初始化事件没回来，就退回静态形象而不是一直转圈。
  useEffect(() => {
    let restoreTimer: number | undefined;

    const handleRestore = () => {
      // 正常运行中的实例不重建：Pixi 销毁渲染器时会调用 WEBGL_lose_context，
      // 每切回一次标签页就主动丢一次上下文，Firefox 控制台会打印
      // "WebGL context was lost."；重建还要重下模型纹理。
      // 只有确实失效（context 丢失后未恢复 / 初始化失败）才走重建。
      if (initRef.current) return;

      restart();
      if (restoreTimer !== undefined) window.clearTimeout(restoreTimer);
      restoreTimer = window.setTimeout(() => {
        // 8 秒仍未 INIT，说明这次恢复初始化卡死，走失败态显示静态形象
        if (!initRef.current) {
          setFailed(true);
          event$?.emit(AvatarEvent.FAILED);
        }
      }, RESTORE_INIT_TIMEOUT_MS);
    };

    window.addEventListener(PAGE_RESTORE_EVENT, handleRestore);
    return () => {
      if (restoreTimer !== undefined) window.clearTimeout(restoreTimer);
      window.removeEventListener(PAGE_RESTORE_EVENT, handleRestore);
    };
  }, [restart, event$]);

  const avatarEvent$ = useEventEmitter<AvatarEvent>();
  avatarEvent$.useSubscription((target) => {
    switch (target) {
      case AvatarEvent.CONTEXT_LOST: {
        setInitState(false);
        event$?.emit(AvatarEvent.LOADING);
        // 浏览器不一定能修复上下文：超过兜底时间仍未 restored 就退回静态形象，
        // 避免 GPU 侧已放弃时页面一直停在转圈状态。
        clearContextLostTimer();
        contextLostTimerRef.current = window.setTimeout(() => {
          contextLostTimerRef.current = undefined;
          if (initRef.current) return;
          setFailed(true);
          event$?.emit(AvatarEvent.FAILED);
        }, CONTEXT_LOST_FALLBACK_MS);
        break;
      }
      case AvatarEvent.CONTEXT_RESTORED: {
        restart();
        break;
      }
      case AvatarEvent.INIT: {
        clearContextLostTimer();
        setInitState(true);
        event$?.emit(AvatarEvent.INIT);
        // 模型已就绪：先让头像退出，模型延迟 0.2s 再淡入，避免两者叠加出现重影
        event$?.emit(AvatarEvent.SHOW);
        break;
      }
      case AvatarEvent.FAILED: {
        setFailed(true);
        event$?.emit(AvatarEvent.FAILED);
        break;
      }
    }
  });

  const unavailable = failed || webglSupport === 'unsupported' || cubismSDKStatus === 'error';
  if (!active || unavailable) return <AvatarStatus failed={unavailable} />;

  return (
    <div className="relative size-full">
      <AnimatePresence>
        {!init && (
          <m.div
            key="avatar-loading"
            className="avatar-loading absolute inset-0 flex items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { delay: 0.2 } }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <AvatarStatus />
          </m.div>
        )}
        <Suspense fallback={null}>
          {cubismSDKStatus === 'ready' && (
            <AvatarCore
              key={`avatar-${instanceKey}`}
              className="size-full"
              initial={{ opacity: 0 }}
              animate={{ opacity: init ? 1 : 0 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
              event$={avatarEvent$}
            />
          )}
        </Suspense>
      </AnimatePresence>
    </div>
  );
};
