#!/usr/bin/env bun
/**
 * 把 `src/scripts/` 下的首帧脚本拼成字符串常量模块 `src/scripts/inline-scripts.gen.ts`。
 *
 * 背景：这些脚本必须在解析期同步执行（内核能力检测、视口高度落位），之前以
 * `<script src>` 同步外链引用，Next 只把它们当静态资产原样拷贝，既不参与压缩，
 * 也不参与打包，于是每个脚本都变成一个单独的**渲染阻塞请求**：PageSpeed 的
 * 「渲染阻塞请求」里 `app-height.min.js` 2.7 KiB / `browser-check.js` 2.2 KiB
 * 各占一条，两次完整往返全落在关键路径上。
 *
 * 做法：把脚本写成字符串常量，`head-scripts.tsx` 用 `dangerouslySetInnerHTML`
 * 内联进 `<head>`：请求数归零，执行时机与顺序不变（仍然同步、仍然在样式表与主体之前）。
 *
 * 代价是 HTML 变大（两个脚本 gzip 后约 3 KB）。HTML 与首字节同一次响应回来，
 * 而外链要多两轮往返，这笔交换是合的。
 *
 * 为什么只有 app-height 过 esbuild：`browser-check.js` 要在**过旧内核**上先跑完
 * 才有可能跳转（它就是干这个的）。esbuild 的 target 是本项目的浏览器底线（chrome125 等），
 * 会把 `var` 改写成 `let`，旧内核解析时直接 SyntaxError，反而让兜底失效。
 * 所以这条只做「不改语法」的拼接，保持 ES5 写法原样内联。
 *
 * 产物需要提交入库：CI（`.github/workflows/main.yml`）只做 `bun install` +
 * `bun run build`，不会跑本脚本；改了源码要重新生成，否则线上还是旧字符串。
 * `--check` 用来发现这种漂移（只比对、不写文件）。
 *
 * 用法：
 *   bun run tooling/build-scripts.ts           # 生成 / 覆盖产物
 *   bun run tooling/build-scripts.ts --check   # 只校验产物是否最新，不一致退出码 1
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

import { transformSync } from 'esbuild';

type Target = {
  /** 源文件（保留在仓库里，供阅读与修改） */
  source: string;
  /** 生成的导出名（`head-scripts.tsx` 直接引用） */
  exportName: string;
  /** 是否过 esbuild；要兼容过旧内核的脚本必须为 false（见文件头说明） */
  minify: boolean;
};

const TARGETS: Target[] = [
  { source: 'src/scripts/domain-normalize.js', exportName: 'DOMAIN_NORMALIZE_SCRIPT', minify: false },
  { source: 'src/scripts/browser-check.js', exportName: 'BROWSER_CHECK_SCRIPT', minify: false },
  { source: 'src/scripts/app-height.js', exportName: 'APP_HEIGHT_SCRIPT', minify: true },
];

/** 内联模块（产物，提交入库） */
const OUTPUT = 'src/scripts/inline-scripts.gen.ts';

/** 与 `src/config/site/browser.ts` 的站点浏览器底线对齐，不必压到更老的语法 */
const TARGET_BROWSERS = ['chrome125', 'edge125', 'firefox126', 'safari17.5'];

const HEADER =
  '// 由 tooling/build-scripts.ts 生成，请勿直接编辑；' +
  '改脚本请改 src/scripts/ 下的源码后重新执行 bun run scripts:build\n';

const gzipSize = (text: string): number => gzipSync(Buffer.from(text)).length;

/**
 * 转成可安全放进内联 `<script>` 的字符串字面量。
 *
 * `</script` 会被 HTML 解析器当成结束标签，必须切开；`<\/script` 在 JS 里等价，
 * 在 JSON 里也是合法的转义。
 */
const toLiteral = (code: string): string =>
  JSON.stringify(code).replace(/<\/(script)/gi, '<\\/$1');

const buildExport = (target: Target): string => {
  const code = readFileSync(target.source, 'utf8');

  let body = code.trim();
  if (target.minify) {
    const result = transformSync(code, {
      loader: 'js',
      minify: true,
      // 只做压缩，不打包：脚本本身是自执行 IIFE，没有任何 import
      target: TARGET_BROWSERS,
      charset: 'utf8',
      legalComments: 'none',
    });
    for (const warning of result.warnings) {
      console.warn(`[build-scripts] ${target.source}: ${warning.text}`);
    }
    body = result.code.trim();
  }

  console.log(
    `[build-scripts] ${target.source} ${Buffer.byteLength(code)} B → ` +
      `${Buffer.byteLength(body)} B（gzip ${gzipSize(body)} B）→ ${target.exportName}`,
  );
  return `export const ${target.exportName} = ${toLiteral(body)};\n`;
};

const checkOnly = process.argv.includes('--check');
const next = `${HEADER}\n${TARGETS.map(buildExport).join('\n')}`;

let current: string | undefined;
try {
  current = readFileSync(OUTPUT, 'utf8');
} catch {
  current = undefined;
}

const summary = `${OUTPUT} ${Buffer.byteLength(next)} B（gzip ${gzipSize(next)} B）`;

if (current === next) {
  console.log(`[build-scripts] 最新 ${summary}`);
  process.exit(0);
}

if (checkOnly) {
  console.error(`[build-scripts] 产物过期 ${summary}，请执行 bun run scripts:build`);
  process.exit(1);
}

writeFileSync(OUTPUT, next);
console.log(`[build-scripts] 已写入 ${summary}`);
