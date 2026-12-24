#!/usr/bin/env bun
/**
 * 把 `src/scripts/` 下的首帧脚本压成 `*.min.js`（产物入库，运行时不再过任何压缩器）。
 *
 * 背景：这些脚本以 `?url` 资产的形式被页面同步引用（`<script src>`），Next 只会把
 * 它们当静态文件原样拷贝，既不 minify 也不参与压缩统计。`app-height.js` 就是一个
 * 典型：19.6 KB 原始大小里大半是注释，gzip 后仍有 7.2 KB，落在首帧渲染阻塞请求里。
 *
 * 做法：`esbuild` 已经是 devDependency，用它在构建期把源码 minify 成同名
 * `.min.js`。**源码与注释继续留在仓库里**，只让页面引用压缩产物；这样做的好处是
 * 阅读、review、改逻辑都看源文件，而用户实际下载的是压过的版本。
 *
 * 产物需要提交入库：CI（`.github/workflows/main.yml`）只做 `bun install` +
 * `bun run build`，不会跑本脚本；改了源码要重新生成，否则线上还是旧产物。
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
  /** 压缩产物（提交入库，页面实际引用） */
  output: string;
};

const TARGETS: Target[] = [
  { source: 'src/scripts/app-height.js', output: 'src/scripts/app-height.min.js' },
];

/** 与 `src/config/site/browser.ts` 的站点浏览器底线对齐，不必压到更老的语法 */
const TARGET_BROWSERS = ['chrome125', 'edge125', 'firefox126', 'safari17.5'];

const banner = (source: string): string =>
  `/* 由 tooling/build-scripts.ts 从 ${source} 生成，请勿直接编辑；` +
  `改逻辑请改源文件后重新执行 bun run scripts:build */\n`;

/** 压一个文件，返回最终写入内容（带 banner 与结尾换行） */
const minify = ({ source }: Target): string => {
  const code = readFileSync(source, 'utf8');
  const result = transformSync(code, {
    loader: 'js',
    minify: true,
    // 只做压缩，不打包：脚本本身是自执行 IIFE，没有任何 import
    target: TARGET_BROWSERS,
    charset: 'utf8',
    legalComments: 'none',
  });
  if (result.warnings.length > 0) {
    for (const warning of result.warnings) {
      console.warn(`[build-scripts] ${source}: ${warning.text}`);
    }
  }
  return `${banner(source)}${result.code.trim()}\n`;
};

const gzipSize = (text: string): number => gzipSync(Buffer.from(text)).length;

const checkOnly = process.argv.includes('--check');
let drift = false;

for (const target of TARGETS) {
  const next = minify(target);
  let current: string | undefined;
  try {
    current = readFileSync(target.output, 'utf8');
  } catch {
    current = undefined;
  }

  const sourceSize = readFileSync(target.source).length;
  const summary =
    `${target.source} ${sourceSize} B → ${target.output} ` +
    `${Buffer.byteLength(next)} B（gzip ${gzipSize(next)} B）`;

  if (current === next) {
    console.log(`[build-scripts] 最新 ${summary}`);
    continue;
  }

  if (checkOnly) {
    drift = true;
    console.error(`[build-scripts] 产物过期 ${summary}，请执行 bun run scripts:build`);
    continue;
  }

  writeFileSync(target.output, next);
  console.log(`[build-scripts] 已写入 ${summary}`);
}

if (drift) process.exit(1);
