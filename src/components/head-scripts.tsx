'use client';

import appHeightUrl from '@/scripts/app-height.js?url';
import browserCheckUrl from '@/scripts/browser-check.js?url';
import viewportDiagUrl from '@/scripts/viewport-diag.js?url';

/**
 * 首帧同步脚本只在服务端输出，客户端 hydration 时返回 null。
 *
 * 原因：预览环境、浏览器扩展、运营商等会往 <head> 插入额外的内联 <script>，
 * React 会把它和这里的第一个 <script> 逐个对位比较，导致后续节点整体错位并抛出
 * hydration mismatch。客户端不渲染这些节点后，React 会把它们当作 <head> 单例里
 * 的额外节点直接跳过，脚本本身已由浏览器在解析期执行，行为不受影响。
 */
export function HeadScripts() {
  if (typeof window !== 'undefined') return null;

  return (
    <>
      {/* 内核语法能力检测：360 等浏览器会伪造高版本 Chrome UA，服务端按 UA 放行后
          旧内核解析 ES2022 产物会抛 SyntaxError 导致页面白屏，
          这里在一切脚本之前实测语法能力，不达标立即跳转到版本过低页 */}
      {/* eslint-disable-next-line @next/next/no-sync-scripts --
          必须同步：不达标浏览器应在新语法代码执行前被重定向 */}
      <script src={browserCheckUrl} />
      {/* 视口稳定性：实测 --app-height 并同步 html min-height，修复 iOS 主屏 PWA
          底部黑边；同时标记 ios-standalone。实测值会等样式表就绪后再写入，
          避免在解析期强制排版（Firefox 会因此报无样式内容闪烁）。 */}
      {/* eslint-disable-next-line @next/next/no-sync-scripts --
          必须同步：ios-standalone class 要在首帧绘制前就位，避免状态栏补偿闪一下 */}
      <script src={appHeightUrl} />
      {/* 临时诊断：从外部 App（支付收银台）回到主屏应用时，在底部弹一块小面板，
          显示视口高度、背景容器底边与底部命中元素，用于定位残留直条由谁绘制。
          诊断完成后删除本段与 src/scripts/viewport-diag.js。 */}
      {/* eslint-disable-next-line @next/next/no-sync-scripts --
          只读诊断，不参与渲染，随诊断结束一起移除 */}
      <script src={viewportDiagUrl} />
    </>
  );
}
