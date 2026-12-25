'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils';

// 零依赖 Tooltip：去掉 @radix-ui/react-tooltip / react-popper / floating-ui 整条闭包，
// 对外 API 与类名保持不变（动画仍由 tw-animate-css 的 data-[state] / data-[side] 工具类驱动），
// 仅把 Radix 注入的 --radix-tooltip-content-transform-origin 换成本地 --tooltip-origin。

type Side = 'top' | 'right' | 'bottom' | 'left';
type Align = 'start' | 'center' | 'end';

type TooltipContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  contentRef: React.RefObject<HTMLElement | null>;
  contentId: string;
  delayDuration: number;
};

const TooltipContext = React.createContext<TooltipContextValue | null>(null);

const useTooltipContext = (componentName: string) => {
  const context = React.useContext(TooltipContext);

  if (!context) {
    throw new Error(`${componentName} 必须在 <Tooltip> 内部使用`);
  }

  return context;
};

const composeRefs = <T,>(...refs: Array<React.Ref<T> | undefined>) => {
  return (node: T | null) => {
    refs.forEach((ref) => {
      if (!ref) {
        return;
      }

      if (typeof ref === 'function') {
        ref(node);
        return;
      }

      (ref as React.RefObject<T | null>).current = node;
    });
  };
};

const composeEventHandlers = <E extends React.SyntheticEvent>(
  theirHandler: ((event: E) => void) | undefined,
  ourHandler: (event: E) => void,
) => {
  return (event: E) => {
    theirHandler?.(event);

    if (!event.defaultPrevented) {
      ourHandler(event);
    }
  };
};

// ——— Provider：保持原封装的导出形态，本身只透传子节点 ———
type TooltipProviderProps = {
  children?: React.ReactNode;
  delayDuration?: number;
  skipDelayDuration?: number;
  disableHoverableContent?: boolean;
};

const TooltipProvider = ({ children }: TooltipProviderProps) => <>{children}</>;

// ——— Root ———
type TooltipProps = {
  children?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  delayDuration?: number;
  disableHoverableContent?: boolean;
};

const Tooltip = ({
  children,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  delayDuration = 0,
}: TooltipProps) => {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const open = openProp ?? uncontrolledOpen;
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const contentRef = React.useRef<HTMLElement | null>(null);
  const contentId = React.useId();

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (openProp === undefined) {
        setUncontrolledOpen(next);
      }

      onOpenChange?.(next);
    },
    [onOpenChange, openProp],
  );

  const context = React.useMemo<TooltipContextValue>(
    () => ({ open, setOpen, triggerRef, contentRef, contentId, delayDuration }),
    [contentId, delayDuration, open, setOpen],
  );

  return <TooltipContext.Provider value={context}>{children}</TooltipContext.Provider>;
};

// ——— Trigger ———
type TooltipTriggerProps = React.ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean;
};

const TooltipTrigger = React.forwardRef<HTMLElement, TooltipTriggerProps>(
  (
    {
      asChild = false,
      children,
      onPointerMove,
      onPointerLeave,
      onPointerDown,
      onFocus,
      onBlur,
      onClick,
      onKeyDown,
      ...props
    },
    forwardedRef,
  ) => {
    const context = useTooltipContext('TooltipTrigger');
    const openTimerRef = React.useRef<number | undefined>(undefined);
    const openedOnEnterRef = React.useRef(false);
    const pointerDownRef = React.useRef(false);

    React.useEffect(() => {
      const handlePointerUp = () => {
        pointerDownRef.current = false;
      };

      document.addEventListener('pointerup', handlePointerUp);

      return () => {
        document.removeEventListener('pointerup', handlePointerUp);
      };
    }, []);

    React.useEffect(() => {
      return () => {
        window.clearTimeout(openTimerRef.current);
      };
    }, []);

    const openNow = () => {
      window.clearTimeout(openTimerRef.current);
      context.setOpen(true);
    };

    const openDelayed = () => {
      window.clearTimeout(openTimerRef.current);

      if (context.delayDuration <= 0) {
        context.setOpen(true);
        return;
      }

      openTimerRef.current = window.setTimeout(() => context.setOpen(true), context.delayDuration);
    };

    const closeNow = () => {
      window.clearTimeout(openTimerRef.current);
      stopGraceArea();
      context.setOpen(false);
    };

    // Radix 的指针离开语义：离开触发器后不立刻关闭，而是跟着指针走——
    // 只要指针还落在「触发器 ∪ 内容」的外接矩形里就保持打开（因此穿过 12~16px 的
    // 间隙、甚至指针停在原地而触发器被父级重排挪走，都不会误关）。
    const graceCleanupRef = React.useRef<(() => void) | null>(null);

    function stopGraceArea() {
      graceCleanupRef.current?.();
      graceCleanupRef.current = null;
    }

    const startGraceArea = () => {
      stopGraceArea();

      const handlePointerMove = (event: PointerEvent) => {
        const trigger = context.triggerRef.current?.getBoundingClientRect();

        if (!trigger) {
          return;
        }

        const content = context.contentRef.current?.getBoundingClientRect();
        const left = Math.min(trigger.left, content?.left ?? trigger.left);
        const right = Math.max(trigger.right, content?.right ?? trigger.right);
        const top = Math.min(trigger.top, content?.top ?? trigger.top);
        const bottom = Math.max(trigger.bottom, content?.bottom ?? trigger.bottom);
        const tolerance = 4;

        const outside =
          event.clientX < left - tolerance ||
          event.clientX > right + tolerance ||
          event.clientY < top - tolerance ||
          event.clientY > bottom + tolerance;

        if (outside) {
          closeNow();
        }
      };

      document.addEventListener('pointermove', handlePointerMove);

      graceCleanupRef.current = () => document.removeEventListener('pointermove', handlePointerMove);
    };

    React.useEffect(() => stopGraceArea, []);

    const handlers = {
      onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
        if (event.pointerType === 'touch' || openedOnEnterRef.current) {
          return;
        }

        openedOnEnterRef.current = true;
        stopGraceArea();
        openDelayed();
      },
      onPointerLeave: () => {
        openedOnEnterRef.current = false;
        startGraceArea();
      },
      onPointerDown: () => {
        if (context.open) {
          context.setOpen(false);
        }

        pointerDownRef.current = true;
      },
      onFocus: () => {
        if (!pointerDownRef.current) {
          openNow();
        }
      },
      onBlur: closeNow,
      onClick: closeNow,
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        if (event.key === 'Escape') {
          closeNow();
        }
      },
    };

    const shared = {
      'data-slot': 'tooltip-trigger',
      'data-state': context.open ? 'open' : 'closed',
      'aria-describedby': context.open ? context.contentId : undefined,
    };

    if (asChild) {
      const child = React.Children.only(children) as React.ReactElement<
        React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<HTMLElement> }
      >;

      const childProps = child.props;

      const nextProps: Record<string, unknown> = {
        ...props,
        ...shared,
        'aria-describedby': childProps['aria-describedby']
          ? `${childProps['aria-describedby']}${context.open ? ` ${context.contentId}` : ''}`
          : shared['aria-describedby'],
        onPointerMove: composeEventHandlers(childProps.onPointerMove, handlers.onPointerMove),
        onPointerLeave: composeEventHandlers(childProps.onPointerLeave, handlers.onPointerLeave),
        onPointerDown: composeEventHandlers(childProps.onPointerDown, handlers.onPointerDown),
        onFocus: composeEventHandlers(childProps.onFocus, handlers.onFocus),
        onBlur: composeEventHandlers(childProps.onBlur, handlers.onBlur),
        onClick: composeEventHandlers(childProps.onClick, handlers.onClick),
        onKeyDown: composeEventHandlers(childProps.onKeyDown, handlers.onKeyDown),
        ref: composeRefs<HTMLElement>(forwardedRef, context.triggerRef, childProps.ref),
      };

      return React.cloneElement(child as React.ReactElement<Record<string, unknown>>, nextProps);
    }

    return (
      <button
        type="button"
        {...props}
        {...shared}
        onPointerMove={composeEventHandlers(onPointerMove, handlers.onPointerMove)}
        onPointerLeave={composeEventHandlers(onPointerLeave, handlers.onPointerLeave)}
        onPointerDown={composeEventHandlers(onPointerDown, handlers.onPointerDown)}
        onFocus={composeEventHandlers(onFocus, handlers.onFocus)}
        onBlur={composeEventHandlers(onBlur, handlers.onBlur)}
        onClick={composeEventHandlers(onClick, handlers.onClick)}
        onKeyDown={composeEventHandlers(onKeyDown, handlers.onKeyDown)}
        ref={composeRefs<HTMLElement>(forwardedRef, context.triggerRef)}
      >
        {children}
      </button>
    );
  },
);

TooltipTrigger.displayName = 'TooltipTrigger';

// ——— Content ———
type TooltipContentProps = React.ComponentPropsWithoutRef<'div'> & {
  side?: Side;
  align?: Align;
  sideOffset?: number;
  avoidCollisions?: boolean;
  collisionPadding?: number;
};

type Position = {
  top: number;
  left: number;
  side: Side;
  origin: string;
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

// 触发器被父级重排「挪位」而不改变自身尺寸时，ResizeObserver 收不到通知。
// 这里用 IntersectionObserver 把观测框收紧到触发器当前矩形：任何位移都会让
// intersectionRatio 偏离 1，从而触发重新定位（floating-ui autoUpdate 的 observeMove 同款做法）。
const observeMove = (element: HTMLElement, onMove: () => void) => {
  const root = document.documentElement;
  let observer: IntersectionObserver | null = null;

  const start = () => {
    observer?.disconnect();

    const { left, top, width, height } = element.getBoundingClientRect();

    if (!width || !height) {
      return;
    }

    const rootMargin =
      [
        -Math.floor(top),
        -Math.floor(root.clientWidth - left - width),
        -Math.floor(root.clientHeight - top - height),
        -Math.floor(left),
      ].join('px ') + 'px';

    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => !entry.isIntersecting || entry.intersectionRatio < 1)) {
          onMove();
          start();
        }
      },
      { root, rootMargin, threshold: 1 },
    );

    observer.observe(element);
  };

  start();

  return () => observer?.disconnect();
};

const OPPOSITE_SIDE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

const getPosition = (
  anchor: DOMRect,
  content: { width: number; height: number },
  preferredSide: Side,
  align: Align,
  sideOffset: number,
  collisionPadding: number,
  avoidCollisions: boolean,
): Position => {
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  const padding = collisionPadding;

  const mainAxis = (targetSide: Side) => {
    switch (targetSide) {
      case 'top':
        return anchor.top - content.height - sideOffset;
      case 'bottom':
        return anchor.bottom + sideOffset;
      case 'left':
        return anchor.left - content.width - sideOffset;
      default:
        return anchor.right + sideOffset;
    }
  };

  const overflows = (targetSide: Side) => {
    switch (targetSide) {
      case 'top':
        return anchor.top - content.height - sideOffset < padding;
      case 'bottom':
        return anchor.bottom + sideOffset + content.height > viewportHeight - padding;
      case 'left':
        return anchor.left - content.width - sideOffset < padding;
      default:
        return anchor.right + sideOffset + content.width > viewportWidth - padding;
    }
  };

  let side = preferredSide;

  if (avoidCollisions && overflows(side) && !overflows(OPPOSITE_SIDE[side])) {
    side = OPPOSITE_SIDE[side];
  }

  const isVertical = side === 'top' || side === 'bottom';
  const offset = mainAxis(side);

  const crossAxis = () => {
    if (isVertical) {
      if (align === 'start') {
        return anchor.left;
      }

      if (align === 'end') {
        return anchor.right - content.width;
      }

      return anchor.left + anchor.width / 2 - content.width / 2;
    }

    if (align === 'start') {
      return anchor.top;
    }

    if (align === 'end') {
      return anchor.bottom - content.height;
    }

    return anchor.top + anchor.height / 2 - content.height / 2;
  };

  const primary = clamp(
    offset,
    padding,
    (isVertical ? viewportHeight - content.height : viewportWidth - content.width) - padding,
  );
  const secondary = clamp(
    crossAxis(),
    padding,
    (isVertical ? viewportWidth - content.width : viewportHeight - content.height) - padding,
  );

  const top = isVertical ? primary : secondary;
  const left = isVertical ? secondary : primary;

  // 缩放原点落在「内容盒朝向触发器的那条边」上，与 floating-ui 的 transformOrigin 一致
  const anchorCenterX = anchor.left + anchor.width / 2;
  const anchorCenterY = anchor.top + anchor.height / 2;

  return {
    top,
    left,
    side,
    origin: `${Math.round(clamp(anchorCenterX - left, 0, content.width))}px ${Math.round(
      clamp(anchorCenterY - top, 0, content.height),
    )}px`,
  };
};

const TooltipContent = React.forwardRef<HTMLDivElement, TooltipContentProps>(
  (
    {
      className,
      children,
      side = 'top',
      align = 'center',
      sideOffset = 0,
      avoidCollisions = true,
      collisionPadding = 0,
      style,
      onAnimationEnd,
      ...props
    },
    forwardedRef,
  ) => {
    const context = useTooltipContext('TooltipContent');
    const { contentRef } = context;
    // mounted 负责「退场动画期间保持挂载」，data-state 只跟 context.open 走
    const [mounted, setMounted] = React.useState(context.open);
    const [position, setPosition] = React.useState<Position | null>(null);

    React.useEffect(() => {
      if (context.open) {
        setMounted(true);
      }
    }, [context.open]);

    const updatePosition = React.useCallback(() => {
      const trigger = context.triggerRef.current;
      const content = contentRef.current;

      if (!trigger || !content) {
        return;
      }

      setPosition(
        getPosition(
          trigger.getBoundingClientRect(),
          // 用 offsetWidth/offsetHeight 而非 getBoundingClientRect：
          // 入场动画的 scale/translate 会污染 rect，布局尺寸才是定位依据
          { width: content.offsetWidth, height: content.offsetHeight },
          side,
          align,
          sideOffset,
          collisionPadding,
          avoidCollisions,
        ),
      );
    }, [align, avoidCollisions, collisionPadding, context.triggerRef, side, sideOffset]);

    React.useLayoutEffect(() => {
      if (!mounted) {
        return;
      }

      updatePosition();

      // 内容或触发器尺寸变化（字体加载完成、text-balance 重排、播放器撑开）后重新定位
      const content = contentRef.current;
      const trigger = context.triggerRef.current;
      const resizeObserver = new ResizeObserver(updatePosition);

      if (content) {
        resizeObserver.observe(content);
      }

      if (trigger) {
        resizeObserver.observe(trigger);
      }

      const stopObserveMove = trigger ? observeMove(trigger, updatePosition) : undefined;

      window.addEventListener('scroll', updatePosition, true);
      window.addEventListener('resize', updatePosition);

      return () => {
        resizeObserver.disconnect();
        stopObserveMove?.();
        window.removeEventListener('scroll', updatePosition, true);
        window.removeEventListener('resize', updatePosition);
      };
    }, [mounted, updatePosition]);

    // ESC 关闭，对齐 Radix 的 DismissableLayer
    React.useEffect(() => {
      if (!context.open) {
        return;
      }

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          context.setOpen(false);
        }
      };

      document.addEventListener('keydown', handleKeyDown);

      return () => {
        document.removeEventListener('keydown', handleKeyDown);
      };
    }, [context]);

    // 动画事件缺失时的兜底卸载
    React.useEffect(() => {
      if (context.open || !mounted) {
        return;
      }

      const timer = window.setTimeout(() => setMounted(false), 300);

      return () => {
        window.clearTimeout(timer);
      };
    }, [context.open, mounted]);

    const handleAnimationEnd = (event: React.AnimationEvent<HTMLDivElement>) => {
      onAnimationEnd?.(event);

      if (!context.open && event.target === event.currentTarget) {
        setMounted(false);
      }
    };

    if (!mounted) {
      return null;
    }

    return createPortal(
      <div
        role="tooltip"
        id={context.contentId}
        data-slot="tooltip-content"
        data-state={context.open ? 'open' : 'closed'}
        data-side={position?.side ?? side}
        ref={composeRefs<HTMLElement>(forwardedRef, contentRef)}
        className={cn(
          'text-primary-foreground animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 pointer-events-none z-50 w-fit origin-(--tooltip-origin) rounded-sm bg-[#4f595f]/40 px-3 py-1.5 text-xs text-balance',
          className,
        )}
        style={
          {
            position: 'fixed',
            top: position?.top ?? 0,
            left: position?.left ?? 0,
            visibility: position ? undefined : 'hidden',
            '--tooltip-origin': position?.origin ?? 'center',
            ...style,
          } as React.CSSProperties
        }
        onAnimationEnd={handleAnimationEnd}
        {...props}
      >
        {children}
      </div>,
      document.body,
    );
  },
);

TooltipContent.displayName = 'TooltipContent';

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
