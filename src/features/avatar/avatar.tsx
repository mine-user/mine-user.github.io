'use client';

import React, { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { AnimatePresence } from '@/vendor/motion/react/index.mjs';
import * as m from '@/vendor/motion/react-m/index.mjs';
import cubismCoreUrl from '@/vendor/live2d/assets/live2dcubismcore.min.js?url';

import { AvatarErrorBoundary } from './avatar-error-boundary';
import { purgeAvatarAssetCache, reportAvatarFailure } from './recovery';
import { AvatarStatus } from './status';

import { BasicsProps } from '@/components/ui/types';

import useEventEmitter, { EventEmitter } from '@/hooks/use-event-emitter';
import useExternal from '@/hooks/use-external';
import { PAGE_RESTORE_EVENT } from '@/lib/app-events';

import { AvatarEvent } from './events';

const AvatarCore = lazy(() => import('./avatar-core.tsx'));

/** 单次初始化超时：资源迟迟不返回时不要一直转圈，交给自动重试 */
const INIT_TIMEOUT_MS = 8000;

/** 弱网 / 省流量模式下的单次超时：宁可多等一会儿，也不要一上来就判失败 */
const SLOW_INIT_TIMEOUT_MS = 18000;

/** 最多尝试次数（首次 + 1 次自动重试）：再失败就停到可点重试的失败态 */
const MAX_INIT_ATTEMPTS = 2;

/** 两次尝试之间的间隔：给边缘节点回源和 SW 缓存清理留一点时间 */
const RETRY_DELAY_MS = 800;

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

type ConnectionLike = {
  saveData?: boolean;
  effectiveType?: string;
};

/**
 * 单次初始化的时间预算。
 *
 * 省流量模式或 2G/3G 下，模型纹理与 Cubism Core 走完一轮 DNS + TLS + 回源
 * 十几秒很常见；原先固定 8 秒等于在弱网里必然判失败，随后整页刷新又重走一遍。
 */
const getInitBudgetMs = (): number => {
  const connection = (navigator as Navigator & { connection?: ConnectionLike }).connection;
  if (!connection) return INIT_TIMEOUT_MS;
  if (connection.saveData) return SLOW_INIT_TIMEOUT_MS;
  const type = connection.effectiveType;
  if (type === 'slow-2g' || type === '2g' || type === '3g') return SLOW_INIT_TIMEOUT_MS;
  return INIT_TIMEOUT_MS;
};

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

  const coreReady = cubismSDKStatus === 'ready';

  const [instanceKey, setInstanceKey] = useState(0);
  const attemptRef = useRef(0);
  const retryTimerRef = useRef<number | undefined>(undefined);
  const clearRetryTimer = React.useCallback(() => {
    if (retryTimerRef.current !== undefined) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = undefined;
    }
  }, []);

  const contextLostTimerRef = useRef<number | undefined>(undefined);
  const clearContextLostTimer = React.useCallback(() => {
    if (contextLostTimerRef.current !== undefined) {
      window.clearTimeout(contextLostTimerRef.current);
      contextLostTimerRef.current = undefined;
    }
  }, []);

  /**
   * 单次尝试失败后的统一出口：还能再试就自动重试，否则停到可点重试的失败态。
   *
   * 形象初始化最常见的失败不是抛错，而是「请求不返回」：模型纹理或 Cubism Core
   * 卡在弱网、边缘节点回源或 SW 的 CacheFirst 里，页面就一直转圈。这种情况
   * 重试一次基本都能命中已回源的边缘缓存，比让用户自己刷新整页有效得多。
   */
  const handleFailure = React.useCallback(
    (reason: string, detail?: unknown) => {
      if (initRef.current) return;
      reportAvatarFailure(reason, detail);

      const nextAttempt = attemptRef.current + 1;
      if (nextAttempt >= MAX_INIT_ATTEMPTS) {
        setFailed(true);
        event$?.emit(AvatarEvent.FAILED);
        return;
      }

      attemptRef.current = nextAttempt;
      // 重试前清掉 SW 里可能已损坏或卡住的形象资源副本，让这次真的回源
      void purgeAvatarAssetCache();
      clearRetryTimer();
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = undefined;
        setInitState(false);
        setInstanceKey((current) => current + 1);
      }, RETRY_DELAY_MS);
    },
    [clearRetryTimer, event$, setInitState],
  );

  const restart = React.useCallback(() => {
    clearContextLostTimer();
    clearRetryTimer();
    attemptRef.current = 0;
    void purgeAvatarAssetCache();
    setInitState(false);
    setFailed(false);
    setInstanceKey((current) => current + 1);
    event$?.emit(AvatarEvent.LOADING);
  }, [clearContextLostTimer, clearRetryTimer, event$, setInitState]);

  useEffect(
    () => () => {
      clearContextLostTimer();
      clearRetryTimer();
    },
    [clearContextLostTimer, clearRetryTimer],
  );

  // 超时看门狗从「Cubism Core 就绪」开始计时：先前从 arm 起算，等于把脚本与
  // chunk 的下载时间也计进 8 秒预算，弱网里会在初始化真正开始前就判失败。
  useEffect(() => {
    if (!active || !coreReady || failed || init) return;
    const timer = window.setTimeout(() => {
      if (initRef.current) return;
      handleFailure('init-timeout');
    }, getInitBudgetMs());
    return () => window.clearTimeout(timer);
  }, [active, coreReady, failed, handleFailure, init, instanceKey]);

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
        clearRetryTimer();
        attemptRef.current = 0;
        setInitState(true);
        event$?.emit(AvatarEvent.INIT);
        // 模型已就绪：先让头像退出，模型延迟 0.2s 再淡入，避免两者叠加出现重影
        event$?.emit(AvatarEvent.SHOW);
        break;
      }
      case AvatarEvent.FAILED: {
        // 初始化真的抛错（模型解析失败、纹理解码失败等）也先自动重试一次：
        // 弱网下的失败多半是资源没拿全，重试往往能过
        handleFailure('core-error');
        break;
      }
    }
  });

  const unavailable = failed || webglSupport === 'unsupported' || cubismSDKStatus === 'error';
  if (!active || unavailable) {
    // WebGL 本身不支持就没有重试的意义；其余失败都可以原地再试一次
    const retryable = webglSupport === 'supported';
    return (
      <AvatarStatus
        failed={unavailable}
        onRetry={
          retryable
            ? cubismSDKStatus === 'error'
              ? // Core 脚本已失败：useExternal 不会重建同一个 script，只能整页重来
                () => window.location.reload()
              : restart
            : undefined
        }
      />
    );
  }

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
        <AvatarErrorBoundary onRetry={restart}>
          <Suspense fallback={null}>
            {coreReady && (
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
        </AvatarErrorBoundary>
      </AnimatePresence>
    </div>
  );
};
