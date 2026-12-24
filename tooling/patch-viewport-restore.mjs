import { readFileSync, writeFileSync } from 'node:fs';

const rel = process.argv[2] || 'src/scripts/app-height.js';
let s = readFileSync(rel, 'utf8');

const patch = (from, to) => {
  const hits = s.split(from).length - 1;
  if (hits !== 1) throw new Error(`片段命中 ${hits} 次，需恰好 1 次：${from.slice(0, 60)}`);
  s = s.replace(from, to);
};

patch('  var nudgeViewport = function () {\n', '  var nudgeViewport = function (force) {\n');
patch('    if (userInteracted) return;\n', '    if (userInteracted && !force) return;\n');
patch(
  `  // 后台恢复后重新测量并复位滚动：锁屏期间视口尺寸可能变化
  var onRestore = function () {
    markStandalone();
    scheduleMeasure();
    scheduleScrollReset();
  };`,
  `  /* 从外部 App（支付收银台等）回到主屏应用：系统不会重做那次「把 web view 拉到
   * 全屏」的视口配置，innerHeight 会停在比屏幕矮一条的高度；而 allowStretch 早在
   * 首屏 5.2s 后就被关掉、回弹又被 userInteracted 拦住，--app-height 于是一直停在
   * 偏短值，页面底部露出无法绘制的直条（表现为关闭弹窗后残留一条底部遮罩）。
   * 恢复可见时重开拉伸窗口并补一次回弹，落位仍交给常规测量。 */
  var restoreViewport = function () {
    if (!ios || !isStandalone() || isWco() || !window.screen) return;
    if (window.innerWidth >= window.innerHeight) return;
    var gap = (window.screen.height || 0) - (window.innerHeight || 0);
    if (gap <= 24 || gap >= 400) return;
    allowStretch = true;
    nudgeCount = 0;
    nudgeViewport(true);
  };

  // 后台恢复后重新测量并复位滚动：锁屏期间视口尺寸可能变化
  var onRestore = function () {
    markStandalone();
    restoreViewport();
    scheduleMeasure();
    scheduleScrollReset();
  };`,
);

writeFileSync(rel, s);
console.log(`patched ${rel}`);
