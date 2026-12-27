'use client';

import { useEffect, useState } from 'react';

import { PAGE_RESTORE_EVENT, SITE_CONTENT_READY_EVENT } from '@/lib/app-events';
import { cn } from '@/lib/utils';

/** 加载圈至少停留的时间，避免秒开时只闪一下反而显得突兀 */
const MIN_VISIBLE_MS = 300;
/** 兜底时间：字体或图片异常时不至于一直卡在加载页 */
const MAX_WAIT_MS = 10_000;
/** 与样式中的淡出时长保持一致 */
const FADE_OUT_MS = 450;

/**
 * 首帧内联脚本，做两件事：
 *
 * 1. 自动化环境判定：webdriver、预览参数、无头截图 UA 一律给 <html> 打 preload-skip 标记。
 * 2. 揭遮罩：字体就绪 + 首屏图片解码完成后（至少 300 ms，最多 3 s）给 <html>
 *    打 preload-revealed，由 CSS 淡出遮罩。
 *
 * 第 2 条是本轮 LCP 优化的关键：之前揭遮罩要等 Home 的 useEffect 派发 contentReady，
 * 也就是必须等 React 水合。字体几百毫秒就好了，用户却要盯着加载圈等到 JS 跑完，
 * 首屏内容一直盖在遮罩下，PageSpeed 里就成了 2,240 ms 的「元素渲染延迟」。
 * 改成内联脚本后，遮罩时长只取决于字体与首屏图片，与 JS chunk 无关。
 *
 * 内联而不是外链：这段很小，做成 `?url` 资产会多出一次渲染阻塞请求
 * （Lighthouse 里就是「请求正在屏蔽网页的初始渲染」），而且遮罩会先闪一帧再隐藏。
 */
const PRELOAD_SCRIPT =
  '(function(){try{' +
  "var nav=window.navigator||{};" +
  "var ua=nav.userAgent||'';" +
  "var q=window.location.search||'';" +
  'var root=document.documentElement;' +
  "if(nav.webdriver||/[?&]preview=1(?:&|$)/.test(q)||" +
  "/HeadlessChrome|Vercel-Screenshot|IGA-Screenshot/i.test(ua))" +
  "root.classList.add('preload-skip');" +
  'var done=false;' +
  'var reveal=function(){if(done)return;done=true;' +
  "root.classList.add('preload-revealed');};" +
  'var delay=function(ms){return new Promise(function(r){setTimeout(r,ms);});};' +
  'var fonts=(document.fonts&&document.fonts.ready)?document.fonts.ready:Promise.resolve();' +
  'var images=new Promise(function(r){' +
  'var run=function(){var list=document.images||[];var pending=[];' +
  'for(var i=0;i<list.length;i++){var img=list[i];' +
  "if(img.loading!=='lazy'&&typeof img.decode==='function'){" +
  'pending.push(img.decode().catch(function(){}));}}' +
  'Promise.all(pending).then(function(){r();},function(){r();});};' +
  "if(document.readyState==='loading'){" +
  "document.addEventListener('DOMContentLoaded',run,{once:true});" +
  '}else{run();}});' +
  'Promise.race([Promise.all([delay(300),fonts,images]),delay(3000)])' +
  '.then(reveal,reveal);' +
  "window.addEventListener('pageshow',function(e){if(e&&e.persisted)reveal();});" +
  '}catch(e){}})();';

type Phase = 'loading' | 'leaving' | 'done';

/** 首屏加载页：等待字体与首屏图片就绪后淡出。 */
export const SitePreloader = () => {
  const [phase, setPhase] = useState<Phase>('loading');

  useEffect(() => {
    const startedAt = performance.now();
    const timers: number[] = [];
    let finished = false;

    const reveal = (immediate = false) => {
      if (finished) return;
      finished = true;

      // 从后台恢复时直接放行，不再等最小展示时间——此时资源早已就绪，
      // 继续等待只会让遮罩多盖一段时间，看起来像白屏。
      const remaining = immediate
        ? 0
        : Math.max(0, MIN_VISIBLE_MS - (performance.now() - startedAt));
      timers.push(
        window.setTimeout(() => {
          setPhase('leaving');
          timers.push(window.setTimeout(() => setPhase('done'), FADE_OUT_MS));
        }, remaining),
      );
    };

    // 只认协调器广播的统一恢复信号，不再各自判断 visibilitychange / pageshow 顺序。
    // 无论遮罩当前停在 loading 还是 leaving，恢复时都强制放行并收尾。
    const onRestore = () => {
      reveal(true);
      setPhase('done');
    };
    window.addEventListener(PAGE_RESTORE_EVENT, onRestore);

    // 不直接等 window load：它还会算上统计脚本、Service Worker 等与首屏无关的资源，
    // 慢网时会把加载页拖到兜底时间。字体、首屏图片与主体就绪后即可交还页面。
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    let handleContentReady: (() => void) | undefined;
    // 遮罩的可见时长已经由内联脚本（PRELOAD_SCRIPT）接管；这里保留 contentReady
    // 只作为水合后的幂等收尾（卸掉遮罩节点），不再决定用户何时看到页面。
    const contentReady = document.querySelector('.home-stack')
      ? document.documentElement.dataset.siteContentReady === 'true'
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            handleContentReady = () => resolve();
            window.addEventListener(SITE_CONTENT_READY_EVENT, handleContentReady, { once: true });
          })
      : Promise.resolve();

    // 只等首屏会立即展示的图片；loading="lazy" 的交还给浏览器按需加载。
    const imagesReady = Promise.allSettled(
      Array.from(document.images)
        .filter((image) => image.loading !== 'lazy' && typeof image.decode === 'function')
        .map((image) => image.decode()),
    );

    const timedOut = new Promise<void>((resolve) => {
      timers.push(window.setTimeout(resolve, MAX_WAIT_MS));
    });

    void Promise.race([Promise.all([fontsReady, imagesReady, contentReady]), timedOut]).then(() =>
      reveal(),
    );

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      if (handleContentReady) {
        window.removeEventListener(SITE_CONTENT_READY_EVENT, handleContentReady);
      }
      window.removeEventListener(PAGE_RESTORE_EVENT, onRestore);
    };
  }, []);

  if (phase === 'done') return null;

  return (
    <>
      <noscript>
        {/* 脚本不可用时没有机会淡出，直接让出页面 */}
        <style>{'#site-preloader{display:none}'}</style>
      </noscript>
      {/* 自动化环境直接隐藏遮罩。内联同步执行：外链会多一个渲染阻塞请求，
          异步则遮罩先闪一帧再隐藏；跳过规则在全局 CSS 里，组件卸载后也不失效 */}
      <script dangerouslySetInnerHTML={{ __html: PRELOAD_SCRIPT }} />
      {/* 纯 CSS 兜底：JS chunk 404 时 React 不会 hydrate，遮罩不能永远盖住 SSR 内容 */}
      <style>
        {'@keyframes site-preloader-failsafe{to{opacity:0;visibility:hidden}}#site-preloader{animation:site-preloader-failsafe 0s linear 12s forwards}'}
      </style>
      <style>
        {`
          .site-preloader__center {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
          }
          html.ios-standalone .site-preloader__center {
            display: block;
            padding: 0;
          }
          html.ios-standalone .site-preloader__spinner {
            position: absolute;
            left: 50%;
            top: calc(var(--preload-center, 50%) + var(--safe-top));
            transform: translate(-50%, -50%);
          }
        `}
      </style>
      <div
        id="site-preloader"
        role="status"
        aria-live="polite"
        aria-label="页面加载中"
        style={{
          backgroundColor: 'var(--site-base)',
          // 与背景层同源：主屏的布局视口可能比物理屏幕矮一截（系统色带 / 工具栏），
          // 遮罩改用大视口高度铺满，避免淡出前与淡出瞬间底部露出系统底色。
          top: 'calc(-1 * var(--safe-top))',
          left: 'calc(-1 * var(--safe-left))',
          width: 'calc(100% + var(--safe-left) + var(--safe-right))',
          height: 'calc(100vh + var(--safe-top) + var(--safe-bottom))',
        }}
        className={cn(
          'fixed z-[1000] transition-opacity duration-[450ms] ease-out',
          phase === 'leaving' && 'pointer-events-none opacity-0',
        )}
      >
        {/* 加载圈是功能性的进度反馈，不随 reduced-motion 停转；冻结的圈会让人以为卡住了。
            普通浏览器用安全区内的 flex 内容盒居中，避免遮罩为铺满安全区而外扩后，
            仍按整个遮罩高度计算 50% 导致偏移；iOS 主屏冷启动则继续使用
            app-height.js 写入的物理屏幕高度锚点。 */}
        <div className="site-preloader__center" aria-hidden="true">
          <div className="site-preloader__spinner">
            <svg
              // iOS 上细线 SVG 逐帧重绘会发颤，提到合成层后整块旋转
              style={{ willChange: 'transform', backfaceVisibility: 'hidden' }}
              className="size-12 animate-spin"
              viewBox="0 0 50 50"
              aria-hidden="true"
            >
              <circle cx="25" cy="25" r="20" fill="none" strokeWidth="2.5" className="stroke-white/10" />
              <circle
                cx="25"
                cy="25"
                r="20"
                fill="none"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="30 96"
                className="stroke-brand"
              />
            </svg>
          </div>
        </div>
        <span className="sr-only">正在加载</span>
      </div>
    </>
  );
};
