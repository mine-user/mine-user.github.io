'use client';
import React, { useEffect } from 'react';

import { logger } from '@/lib/logger';
import type { MotionProps } from '@/vendor/motion/react/index.mjs';
import * as m from '@/vendor/motion/react-m/index.mjs';
import { Application } from '@/vendor/pixi/app/index.mjs';
import {
  BaseTexture,
  BatchRenderer,
  ShaderSystem,
  Texture,
  extensions,
} from '@/vendor/pixi/core/index.mjs';
import { Ticker, TickerPlugin } from '@/vendor/pixi/ticker/index.mjs';
import { install as installCspSafeShaderSystem } from '@/vendor/pixi-unsafe-eval/index.mjs';
import { Live2DModel } from '@/features/avatar/live2d';
import { createLive2DModelSettings } from '@/features/avatar/live2d/model-settings';

import { AvatarEvent } from './events';

import { BasicsProps } from '@/components/ui/types';

import { EventEmitter } from '@/hooks/use-event-emitter';
import { PAGE_RESTORE_EVENT } from '@/lib/app-events';

extensions.add(BatchRenderer, TickerPlugin);
Live2DModel.registerTicker(Ticker);

/**
 * 站点 CSP 不含 'unsafe-eval'（见 src/lib/csp.ts），而 PixiJS 6 的 ShaderSystem
 * 默认用 new Function 生成 uniform 同步函数，初始化时会直接抛错、形象降级为静态图。
 * 这里在创建任何 Renderer 之前换上查表实现，既保住 CSP，也让形象正常渲染。
 */
installCspSafeShaderSystem({ ShaderSystem });

type IAvatarCoreProps = BasicsProps<'canvas'> &
  MotionProps & {
    event$?: EventEmitter<AvatarEvent>;
  };

// 与原始 256px 画布设计保持一致的构图比例，随画布等比缩放。
const BASE_SIZE = 256;

type ModelSettings = ReturnType<typeof createLive2DModelSettings>;

/**
 * 清掉上一轮尝试留在 Pixi 全局纹理缓存里的模型纹理。
 *
 * 纹理加载失败（弱网中途断流、请求被中止）时，Pixi 会把这半截纹理按 URL
 * 缓存下来；实例重建后 `Live2DModel.from` 拿到同一个坏对象，立刻再失败一次，
 * 自动重试等于没试。每次重建都先按 URL 摘掉，代价只是重下 150 KB 纹理。
 */
const clearCachedModelTextures = <T extends ModelSettings>(settings: T): T => {
  for (const texture of settings.FileReferences.Textures) {
    // Pixi 的缓存键可能是原始相对地址，也可能被 Loader 解析成绝对地址，两种都摘
    const keys = [texture];
    try {
      keys.push(new URL(texture, window.location.href).href);
    } catch {
      // 非法地址直接跳过多余那一种
    }
    for (const key of keys) {
      Texture.removeFromCache(key);
      BaseTexture.removeFromCache(key);
    }
  }
  return settings;
};

const AvatarCore: React.FC<IAvatarCoreProps> = ({ event$, ...rest }) => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let initialized = false;
    let contextLost = false;
    let pixiApp: Application | null = null;
    let model: Live2DModel | null = null;
    let initialization: Promise<void> | null = null;
    let resizeFrame = 0;
    let lastWidth = 0;
    let lastHeight = 0;
    let lastResolution = 0;

    const getPixelRatio = () => Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);

    // 以原始 256px 构图为准按宽度等比缩放，画布变化时保持同样的取景。
    const applyModelLayout = (width: number) => {
      if (!model) return;
      const ratio = width / BASE_SIZE;

      model.scale.set(0.125 * ratio);
      model.position.set(-70 * ratio, 10 * ratio);
    };

    const handleContextLost = (contextEvent: Event) => {
      // 必须 preventDefault，浏览器才会尝试恢复上下文；否则 canvas 永久失效
      contextEvent.preventDefault();
      contextLost = true;
      // 上下文已经失效，继续跑 ticker 只会在失效的 GL 上反复提交绘制
      pixiApp?.ticker.stop();
      event$?.emit(AvatarEvent.CONTEXT_LOST);
    };
    const handleContextRestored = () => {
      contextLost = false;
      event$?.emit(AvatarEvent.CONTEXT_RESTORED);
    };

    // 页面不可见或弹窗盖住首屏时暂停渲染：后台标签页 / 弹窗期间继续跑
    // WebGL 每帧绘制只会占 GPU，还会和毛玻璃合成争抢主线程与合成资源。
    const syncTicker = () => {
      if (!pixiApp || contextLost) return;
      const dialogOpen = document.documentElement.classList.contains('site-dialog-open');
      if (document.visibilityState === 'hidden' || dialogOpen) {
        pixiApp.ticker.stop();
      } else {
        pixiApp.ticker.start();
      }
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    document.addEventListener('visibilitychange', syncTicker);
    // bfcache 恢复不一定触发 visibilitychange：这里补一次 ticker 校正，
    // 避免健康实例因为「恢复时不再重建」而停在暂停状态。
    window.addEventListener(PAGE_RESTORE_EVENT, syncTicker);

    const dialogStateObserver = new MutationObserver(syncTicker);
    dialogStateObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const destroy = () => {
      try {
        if (model) {
          model.parent?.removeChild(model);
          model.destroy({ children: true, texture: false, baseTexture: false });
        }

        if (pixiApp && initialized) {
          pixiApp.destroy(false, { children: true });
        }
      } catch (error) {
        // 上下文丢失后销毁纹理/渲染器可能抛错，组件即将整体重建，忽略即可
        logger.debug('虚拟形象销毁时出错（已忽略）', error);
      } finally {
        model = null;
        pixiApp = null;
        initialized = false;
      }
    };

    const initialize = async (width: number, height: number) => {
      try {
        pixiApp = new Application({
          view: canvas,
          width,
          height,
          backgroundColor: 0x000000,
          backgroundAlpha: 0,
          resolution: getPixelRatio(),
          antialias: true,
          // Live2D 只有一层 2D 合成，用集显更省电也更稳：
          // 双显卡笔记本切独显时，驱动重置是 Firefox 丢 context 的常见来源
          powerPreference: 'low-power',
          preserveDrawingBuffer: false,
        });
        initialized = true;
        syncTicker();

        if (disposed) {
          destroy();
          return;
        }

        model = await Live2DModel.from(clearCachedModelTextures(createLive2DModelSettings()), {
          autoInteract: false,
        });

        if (disposed) {
          destroy();
          return;
        }

        model.anchor.set(0, 0);

        pixiApp.stage.addChild(model);
        applyModelLayout(pixiApp.screen.width);
        pixiApp.renderer.render(pixiApp.stage);
        event$?.emit(AvatarEvent.INIT);
      } catch (error) {
        destroy();
        if (disposed) return;

        logger.warn('虚拟形象初始化失败，保留静态形象', error);
        event$?.emit(AvatarEvent.FAILED);
      }
    };

    const syncCanvasSize = () => {
      resizeFrame = 0;
      if (disposed) return;

      const { width, height } = canvas.getBoundingClientRect();
      const nextWidth = Math.round(width);
      const nextHeight = Math.round(height);
      const resolution = getPixelRatio();
      if (nextWidth <= 0 || nextHeight <= 0) return;

      if (pixiApp) {
        if (nextWidth === lastWidth && nextHeight === lastHeight && resolution === lastResolution) return;
        pixiApp.renderer.resolution = resolution;
        pixiApp.renderer.resize(nextWidth, nextHeight);
        lastWidth = nextWidth;
        lastHeight = nextHeight;
        lastResolution = resolution;
        applyModelLayout(nextWidth);
        pixiApp.renderer.render(pixiApp.stage);
      } else if (!initialization) {
        lastWidth = nextWidth;
        lastHeight = nextHeight;
        lastResolution = resolution;
        initialization = initialize(nextWidth, nextHeight);
      }
    };

    const queueCanvasResize = () => {
      if (disposed || resizeFrame) return;
      resizeFrame = window.requestAnimationFrame(syncCanvasSize);
    };

    const resizeObserver = new ResizeObserver(queueCanvasResize);
    resizeObserver.observe(canvas);
    window.addEventListener('resize', queueCanvasResize, { passive: true });
    window.visualViewport?.addEventListener('resize', queueCanvasResize, { passive: true });
    document.addEventListener('fullscreenchange', queueCanvasResize);

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      window.cancelAnimationFrame(resizeFrame);
      window.removeEventListener('resize', queueCanvasResize);
      window.visualViewport?.removeEventListener('resize', queueCanvasResize);
      document.removeEventListener('fullscreenchange', queueCanvasResize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      document.removeEventListener('visibilitychange', syncTicker);
      window.removeEventListener(PAGE_RESTORE_EVENT, syncTicker);
      dialogStateObserver.disconnect();
      if (initialization) {
        void initialization.then(destroy);
      } else {
        destroy();
      }
    };
  }, [event$]);

  return <m.canvas ref={canvasRef} {...rest} />;
};

export default AvatarCore;
