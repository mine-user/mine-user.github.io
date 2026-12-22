import { useEffect, useRef, useState } from 'react';

import useLatest from '@/hooks/use-latest';
import { logger } from '@/lib/logger';

type JsOptions = {
  type: 'js';
  js?: Partial<HTMLScriptElement>;
  keepWhenUnused?: boolean;
};

type CssOptions = {
  type: 'css';
  css?: Partial<HTMLStyleElement>;
  keepWhenUnused?: boolean;
};

type DefaultOptions = {
  type?: never;
  js?: Partial<HTMLScriptElement>;
  css?: Partial<HTMLStyleElement>;
  keepWhenUnused?: boolean;
};

export type Options = JsOptions | CssOptions | DefaultOptions;

// 每个外部资源的引用计数；用 Map 存储动态路径键，避免 __proto__ 等键触发原型污染
const EXTERNAL_USED_COUNT = new Map<string, number>();

export type Status = 'unset' | 'loading' | 'ready' | 'error';

interface LoadResult {
  ref: Element;
  status: Status;
}

type LoadExternal = (path: string, props?: object) => LoadResult;

const loadScript: LoadExternal = (path, props = {}) => {
  const script = document.querySelector(`script[src="${path}"]`);

  if (!script) {
    const newScript = document.createElement('script');
    newScript.src = path;

    Object.assign(newScript, props);

    newScript.setAttribute('data-status', 'loading');
    document.body.appendChild(newScript);

    return {
      ref: newScript,
      status: 'loading',
    };
  }

  return {
    ref: script,
    status: (script.getAttribute('data-status') as Status) || 'ready',
  };
};

const loadCss: LoadExternal = (path, props = {}) => {
  const css = document.querySelector(`link[href="${path}"]`);
  if (!css) {
    const newCss = document.createElement('link');

    newCss.rel = 'stylesheet';
    newCss.href = path;
    Object.assign(newCss, props);
    newCss.setAttribute('data-status', 'loading');
    document.head.appendChild(newCss);

    return {
      ref: newCss,
      status: 'loading',
    };
  }

  return {
    ref: css,
    status: (css.getAttribute('data-status') as Status) || 'ready',
  };
};

const useExternal = (path?: string, options?: Options) => {
  const [resource, setResource] = useState<{ path?: string; status: Status }>(() => ({
    path,
    status: path ? 'loading' : 'unset',
  }));
  const optionsRef = useLatest(options);

  const ref = useRef<Element>(void 0);

  useEffect(() => {
    if (!path) return;

    const currentOptions = optionsRef.current;
    const delimiterIndex = path.search(/[|#]/);
    const pathname = delimiterIndex >= 0 ? path.slice(0, delimiterIndex) : path;
    const isCss =
      currentOptions?.type === 'css' ||
      (!currentOptions?.type && /(^css!|\.css$)/.test(pathname));
    const isJs =
      currentOptions?.type === 'js' || (!currentOptions?.type && /(^js!|\.js$)/.test(pathname));
    if (isCss) {
      const result = loadCss(
        path,
        currentOptions && 'css' in currentOptions ? currentOptions.css : undefined,
      );
      ref.current = result.ref;
      setResource({ path, status: result.status });
    } else if (isJs) {
      const result = loadScript(
        path,
        currentOptions && 'js' in currentOptions ? currentOptions.js : undefined,
      );
      ref.current = result.ref;
      setResource({ path, status: result.status });
    } else {
      // 无法推断外部资源类型，记录错误但不创建元素
      logger.error("Cannot infer the type of external resource, and please provide a type ('js' | 'css'). " + 'Refer to the https://ahooks.js.org/hooks/dom/use-external/#options');
    }

    if (!ref.current) {
      return;
    }

    EXTERNAL_USED_COUNT.set(path, (EXTERNAL_USED_COUNT.get(path) ?? 0) + 1);

    const handler = (event: Event) => {
      const targetStatus = event.type === 'load' ? 'ready' : 'error';
      ref.current?.setAttribute('data-status', targetStatus);
      setResource({ path, status: targetStatus });
    };

    ref.current.addEventListener('load', handler);
    ref.current.addEventListener('error', handler);
    return () => {
      ref.current?.removeEventListener('load', handler);
      ref.current?.removeEventListener('error', handler);

      const remaining = (EXTERNAL_USED_COUNT.get(path) ?? 0) - 1;

      if (remaining <= 0 && !currentOptions?.keepWhenUnused) {
        ref.current?.remove();
        EXTERNAL_USED_COUNT.delete(path);
      } else {
        EXTERNAL_USED_COUNT.set(path, Math.max(0, remaining));
      }

      ref.current = undefined;
    };
    // 仅以 path 为依赖：options 变化不触发资源重载（ahooks 原设计）；如需重载请变更 path
  }, [path, optionsRef]);

  return resource.path === path ? resource.status : path ? 'loading' : 'unset';
};

export default useExternal;
