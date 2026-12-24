import { readFileSync, writeFileSync } from 'node:fs';

const LF = String.fromCharCode(10);
const FILE = 'src/styles/index.css';
const ANCHOR = '  pointer-events: none;' + LF + '  backface-visibility: hidden;' + LF + '}' + LF;
const RULE = [
  '',
  '/* iOS 主屏回到前台后 100lvh 可能比 innerHeight 矮一截（实测 848 对 932），',
  '   容器底边就停在视口底部之上 50px，下方露出 html 底色，表现为「关闭弹窗后',
  '   底部残留直条」。这里用包含块高度兜底：fixed 元素的百分比高度按视口解析，',
  '   再把顶部的负偏移补回来，保证容器始终盖到视口底边之下一点。',
  '   min-height 不会覆盖上面的 height，冷启动视口正常时行为完全不变。 */',
  'html.ios-standalone .detroit-background {',
  '  min-height: calc(100% + var(--safe-top) + 2rem);',
  '}',
  ''
].join(LF);

const css = readFileSync(FILE, 'utf8');
const hits = css.split(ANCHOR).length - 1;
if (hits !== 1) {
  console.error('anchor matches = ' + hits);
  process.exit(1);
}
const next = css.replace(ANCHOR, ANCHOR + RULE);
if (next.length <= css.length) {
  console.error('no change');
  process.exit(1);
}
writeFileSync(FILE, next);
console.log('patched: ' + css.length + ' -> ' + next.length);
