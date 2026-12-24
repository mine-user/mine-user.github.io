/* 临时诊断脚本（诊断完成后整个文件删除）：
 * 定位 iOS 主屏 PWA「关闭弹窗后底部残留直条」到底由谁绘制。
 * 从后台恢复时在页面底部弹出一块小面板，显示视口、背景容器、底部命中元素的实际数据。
 * 点击面板可关闭。删除本文件时同步删掉 head-scripts.tsx 里的引入。 */
(function () { try {
  var BUILD = 'diag-a';
  var PANEL_ID = 'viewport-diag-panel';
  var LF = String.fromCharCode(10);

  var round = function (v) { return Math.round((v || 0) * 10) / 10; };

  var cssVar = function (name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  };

  var describe = function (el) {
    if (!el) return 'none';
    var tag = el.tagName ? el.tagName.toLowerCase() : '?';
    var cls = '';
    if (el.className && typeof el.className === 'string') {
      cls = '.' + el.className.split(' ').slice(0, 3).join('.');
    }
    return (tag + cls).slice(0, 64);
  };

  var panel = null;
  var hide = function () {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
  };

  var show = function (text) {
    hide();
    panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.style.cssText = [
      'position:fixed', 'left:6px', 'right:6px', 'bottom:6px', 'z-index:2147483647',
      'max-height:60%', 'overflow:auto', 'padding:8px 10px',
      'background:rgba(0,0,0,.88)', 'color:#7CFC8A', 'font:10px/1.45 ui-monospace,Menlo,monospace',
      'white-space:pre-wrap', 'word-break:break-all', 'border:1px solid #3a7d44',
      'border-radius:8px', 'text-align:left', 'pointer-events:auto'
    ].join(';');
    panel.textContent = text;
    panel.addEventListener('click', hide);
    document.body.appendChild(panel);
  };

  var collect = function (reason) {
    var vv = window.visualViewport;
    var innerH = window.innerHeight || 0;
    var innerW = window.innerWidth || 0;
    var screenH = window.screen ? window.screen.height : 0;
    var bg = document.querySelector('.detroit-background');
    var bgRect = bg ? bg.getBoundingClientRect() : null;
    var bodyRect = document.body ? document.body.getBoundingClientRect() : null;
    var scrollArea = document.querySelector('[data-slot="scroll-area"]');
    var saRect = scrollArea ? scrollArea.getBoundingClientRect() : null;
    var hit = document.elementFromPoint(Math.round(innerW / 2), Math.round(innerH - 6));
    var hitStyle = hit ? getComputedStyle(hit) : null;
    var lines = [];
    lines.push('BUILD ' + BUILD + ' reason=' + reason);
    lines.push('innerH=' + round(innerH) + ' innerW=' + round(innerW) + ' dpr=' + round(window.devicePixelRatio));
    lines.push('screenH=' + round(screenH) + ' vvH=' + round(vv ? vv.height : 0) + ' vvTop=' + round(vv ? vv.offsetTop : 0));
    lines.push('gap=' + round(screenH - innerH) + ' scrollY=' + round(window.scrollY));
    lines.push('appH=' + cssVar('--app-height') + ' vpH=' + cssVar('--viewport-height'));
    lines.push('safeTop=' + cssVar('--safe-top') + ' safeBottom=' + cssVar('--safe-bottom'));
    lines.push('html.class=' + (document.documentElement.className || '-'));
    lines.push('body.h=' + (bodyRect ? round(bodyRect.height) : 0) + ' body.bottom=' + (bodyRect ? round(bodyRect.bottom) : 0));
    lines.push('scrollArea.h=' + (saRect ? round(saRect.height) : 0) + ' sa.bottom=' + (saRect ? round(saRect.bottom) : 0));
    lines.push('bg.top=' + (bgRect ? round(bgRect.top) : 0) + ' bg.bottom=' + (bgRect ? round(bgRect.bottom) : 0) + ' bg.h=' + (bgRect ? round(bgRect.height) : 0));
    lines.push('hit=' + describe(hit));
    if (hitStyle) {
      lines.push('hit.bg=' + hitStyle.backgroundColor + ' pos=' + hitStyle.position);
    }
    lines.push('standalone=' + (window.matchMedia('(display-mode: standalone)').matches ? 1 : 0) + ' fullscreen=' + (window.matchMedia('(display-mode: fullscreen)').matches ? 1 : 0));
    return lines.join(LF);
  };

  var isAnomaly = function () {
    var innerH = window.innerHeight || 0;
    var innerW = window.innerWidth || 0;
    var screenH = window.screen ? window.screen.height : 0;
    if (screenH - innerH > 40) return true;
    var bg = document.querySelector('.detroit-background');
    if (bg) {
      var rect = bg.getBoundingClientRect();
      if (rect.bottom < innerH - 2) return true;
    }
    var body = document.body;
    if (body) {
      var br = body.getBoundingClientRect();
      if (br.bottom < innerH - 2) return true;
    }
    var hit = document.elementFromPoint(Math.round(innerW / 2), Math.round(innerH - 6));
    if (!hit) return true;
    var tag = hit.tagName ? hit.tagName.toLowerCase() : '';
    return tag === 'html' || tag === 'body';
  };

  var report = function (reason) {
    if (document.readyState === 'loading' || !document.body) return;
    try {
      var force = reason.indexOf('restore') === 0 || isAnomaly();
      var text = collect(reason);
      if (force) show(text);
    } catch (e) { /* 忽略 */ }
  };

  var schedule = function (reason, delay) {
    window.setTimeout(function () { report(reason); }, delay);
  };

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      schedule('restore-visible', 400);
      schedule('restore-visible-late', 1600);
    }
  });
  window.addEventListener('pageshow', function (event) {
    schedule(event.persisted ? 'restore-pageshow' : 'pageshow', 400);
  });
  window.addEventListener('focus', function () { schedule('restore-focus', 600); });
  window.addEventListener('load', function () { schedule('load', 1200); });
} catch (e) { console.error(e); } })();
