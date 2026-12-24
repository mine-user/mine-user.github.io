/**
 * `@pixi/utils` 用到的 `url` 包在本仓库的浏览器入口（替代上游 CJS `url@0.11`）。
 *
 * Pixi 6 整个闭包里只在一处用到 node `url`：`determineCrossOrigin()` 里的
 * `url.parse(anchor.href)`，取 hostname / port / protocol 判断纹理是否跨源。
 * 上游 `url` 是 Node 实现，会连带拖进 `qs`（以及 `side-channel` / `object-inspect` /
 * `get-intrinsic` / `call-bind` 等整条内省闭包）和 `punycode`，在客户端全是死代码，
 * 还会被 Lighthouse 记成「为旧浏览器准备的 polyfill」。
 *
 * 这里用浏览器原生 `URL` 实现同样的三个函数：
 * - `parse` 覆盖 `determineCrossOrigin` 需要的字段，另附 pathname / search / query / hash；
 * - `format` / `resolve` 供 `pixi.utils.url` 这个公开出口使用，按 WHATWG URL 拼装。
 *
 * 上游 `url.js` 仍原样留在同目录，只是不再被引用。本项目改写，登记见
 * `src/vendor/PROVENANCE.md`；重同步由 `tooling/vendor/sync-pixi.ts` 写入。
 */
const ABSOLUTE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

function baseHref() {
  return globalThis.location && globalThis.location.href
    ? globalThis.location.href
    : 'http://localhost/';
}

function toUrl(input) {
  const raw = String(input);
  return ABSOLUTE.test(raw) ? new URL(raw) : new URL(raw, baseHref());
}

export function parse(input) {
  try {
    const url = toUrl(input);
    return {
      href: url.href,
      protocol: url.protocol,
      host: url.host,
      hostname: url.hostname,
      port: url.port,
      pathname: url.pathname,
      search: url.search || null,
      query: url.search ? url.search.slice(1) : null,
      hash: url.hash || null,
    };
  } catch {
    return { protocol: '', hostname: '', port: '', pathname: String(input) };
  }
}

export function format(parts) {
  if (!parts || typeof parts !== 'object') return '';
  if (parts.href) return parts.href;

  let out = '';
  if (parts.protocol) out += parts.protocol + '://';
  if (parts.host) out += parts.host;
  else if (parts.hostname) out += parts.hostname + (parts.port ? ':' + parts.port : '');
  out += parts.pathname || '';
  if (parts.search) out += parts.search;
  else if (parts.query) out += '?' + parts.query;
  if (parts.hash) out += parts.hash.charAt(0) === '#' ? parts.hash : '#' + parts.hash;
  return out;
}

export function resolve(from, to) {
  const target = String(to);
  if (ABSOLUTE.test(target)) return target;
  try {
    return new URL(target, String(from)).href;
  } catch {
    return target;
  }
}

export default { parse, format, resolve };
