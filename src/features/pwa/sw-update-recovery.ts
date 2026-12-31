'use client';

import { SITE_PWA } from '@/config/site';

/**
 * 部署自愈（页面侧）：新 Service Worker 接管时让当前页面跟上版本。
 *
 * 问题形态：HTML 的生命周期比哈希资源长。用户打开页面之后我们又发了一版，他手里
 * 这份文档还引用着上一版的 CSS / JS 哈希，而 Pages 只保留最新一次部署，那些文件
 * 已经 404。表现是控制台里的「…css was preloaded using link preload but not used」、
 * 样式缺失，甚至交互失效；普通刷新若命中同一份缓存副本还会原地复现。
 *
 * 对策：SW 侧已配置 skipWaiting + clientsClaim（见 config/site/pwa.ts），新版本一
 * 激活就抢控制权，浏览器随之派发 controllerchange。这里接住它、刷新一次，让文档与
 * SW 处在同一版本。三条收敛必须有：
 *  - 首次安装不刷新：本次加载前本来没有 controller，clientsClaim 同样会派发
 *    controllerchange，此时刷新纯属浪费一趟往返；
 *  - 冷却窗口：同一份 sessionStorage 里 60 秒内只刷新一次，避免「刷新 → 又检测到
 *    更新 → 再刷新」的死循环；
 *  - 让路：焦点在输入框里或有对话框开着时最多等 45 秒，仍然忙就放弃这次刷新，
 *    绝不吞掉正在填的留言。
 */

/** 冷却窗口的 sessionStorage 键：存上次因 SW 更新刷新页面的时间戳 */
const RELOAD_GUARD_KEY = 'sw-update-reload-at';
const RELOAD_COOLDOWN_MS = 60_000;
/** 「用户正忙」时的重试间隔与最长等待 */
const DEFER_POLL_MS = 1_500;
const DEFER_LIMIT_MS = 45_000;

function readTimestamp(key: string): number {
  try {
    return Number(window.sessionStorage.getItem(key) || 0) || 0;
  } catch {
    // 隐私模式、禁用 Cookie 时 sessionStorage 不可写：退化成「本次加载只刷一次」
    return 0;
  }
}

function writeTimestamp(key: string, value: number): void {
  try {
    window.sessionStorage.setItem(key, String(value));
  } catch {
    // 同上，写不进去也不影响刷新本身
  }
}

/**
 * 现在刷新会不会打断用户：焦点在可编辑控件里，或有对话框开着。
 * 修改留言、选歌、看隐私政策都算，宁可多等一会儿也不清空输入。
 */
export function isUserInteracting(root: Document = document): boolean {
  const active = root.activeElement as HTMLElement | null;
  if (active) {
    const tag = active.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable) {
      return true;
    }
  }
  return root.querySelector('[role="dialog"], [data-slot="dialog-content"]') !== null;
}

/**
 * 监听 SW 接管并在安全时机刷新一次。返回卸载函数（React effect 清理用）。
 *
 * 调用时机：只在生产环境、且本次加载时已经有 SW 在控制页面时才需要，
 * 函数内部会自行判定。
 */
export function watchServiceWorkerUpdate(): () => void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return () => {};
  if (!SITE_PWA.reloadOnUpdate) return () => {};

  const container = navigator.serviceWorker;
  /**
   * 基线：本次加载时是不是已经被某个 SW 控制。
   * 首次访问时是 false —— 紧接着 clients.claim 会派发一次 controllerchange，那只是
   * 「刚刚装好」，不代表版本更替，只把它当作基线；之后再看变化才刷新。这样才能让
   * 「首访后就一直开着的标签页」在后续发版时也能自动跟版，同时不会在首访时白刷一次。
   */
  let hasBaseline = Boolean(container.controller);
  let disposed = false;
  let pollTimer: number | undefined;
  let deferredSince = 0;

  const dispose = () => {
    disposed = true;
    if (pollTimer !== undefined) {
      window.clearTimeout(pollTimer);
      pollTimer = undefined;
    }
  };

  const tryReload = () => {
    if (disposed) return;
    if (isUserInteracting()) {
      if (deferredSince === 0) deferredSince = Date.now();
      // 一直在忙：放弃本次刷新，等下一次部署或用户自己刷新
      if (Date.now() - deferredSince >= DEFER_LIMIT_MS) {
        dispose();
        return;
      }
      if (pollTimer === undefined) {
        pollTimer = window.setTimeout(() => {
          pollTimer = undefined;
          tryReload();
        }, DEFER_POLL_MS);
      }
      return;
    }
    dispose();
    window.location.reload();
  };

  const onControllerChange = () => {
    if (disposed) return;
    if (!hasBaseline) {
      hasBaseline = true;
      return;
    }
    const now = Date.now();
    if (now - readTimestamp(RELOAD_GUARD_KEY) < RELOAD_COOLDOWN_MS) return;
    writeTimestamp(RELOAD_GUARD_KEY, now);
    tryReload();
  };

  container.addEventListener('controllerchange', onControllerChange);

  return () => {
    container.removeEventListener('controllerchange', onControllerChange);
    dispose();
  };
}
