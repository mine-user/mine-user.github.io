'use client';

import { APP_HEIGHT_SCRIPT, BROWSER_CHECK_SCRIPT } from '@/scripts/inline-scripts.gen';

const DOMAIN_NORMALIZE_SCRIPT = `(function () {
  try {
    var host = (window.location.hostname || '').toLowerCase();
    var canonicalHost = 'www.zhang-wentao.tech';

    if (host === canonicalHost) return;

    if (host !== 'zhang-wentao.tech' && host !== 'mine-user.github.io') return;

    var pathAndQuery =
      window.location.pathname + window.location.search + window.location.hash;
    window.location.replace('https://' + canonicalHost + pathAndQuery);
  } catch (e) {}
})();`;

/**
 * 旧 HTML 引用已删除 chunk 时的自愈脚本（内联，不产生额外请求）。
 *
 * 背景：HTML 不匹配 /_next/static/* 的长缓存规则，仍可能在短时间内被浏览器或
 * 边缘缓存保留。发布后，访客手里的旧 HTML 可能去请求上一版已删除的 hash chunk，
 * 表现为 404 / 白屏，而且普通刷新仍可能命中同一份缓存副本。
 *
 * 对策：监听脚本加载失败与 chunk 动态导入失败，带 _r 参数重新导航一次
 * （新 URL 绕开浏览器缓存，拿到新 HTML 与新 manifest），10 秒冷却避免死循环；
 * 自动化环境（webdriver）不介入，避免打乱截图与 E2E。
 */
const PRELOAD_SKIP_SCRIPT = `(function(){try{
  var nav=window.navigator||{};
  var ua=nav.userAgent||'';
  var q=window.location.search||'';
  if(nav.webdriver||/[?&]preview=1(?:&|$)/.test(q)||
  /HeadlessChrome|Vercel-Screenshot|IGA-Screenshot/i.test(ua)){
    document.documentElement.classList.add('preload-skip');
  }
}catch(e){}})();`;

const CHUNK_RECOVERY_SCRIPT = `(function(){try{
if(window.navigator&&window.navigator.webdriver)return;
var KEY='chunk-recovery';
var COOLDOWN=10000;
var busy=false;
var recover=function(){
  if(busy)return;
  busy=true;
  var now=Date.now();
  try{
    var last=Number(window.sessionStorage.getItem(KEY)||0);
    if(now-last<COOLDOWN){busy=false;return;}
    window.sessionStorage.setItem(KEY,String(now));
  }catch(e){}
  var target=window.location.href;
  try{
    var url=new URL(window.location.href);
    url.searchParams.set('_r',String(now));
    target=url.toString();
  }catch(e){}
  window.location.replace(target);
};
window.addEventListener('error',function(event){
  var node=event.target;
  if(!node||node.tagName!=='SCRIPT')return;
  var src=node.src||'';
  // 只处理本站脚本：第三方脚本失败不该触发整页重载
  if(src&&src.indexOf(window.location.origin+'/')!==0)return;
  recover();
},true);
window.addEventListener('unhandledrejection',function(event){
  var reason=event.reason;
  var text=String((reason&&(reason.message||reason))||'');
  if(!/ChunkLoadError|Loading chunk|Failed to load chunk|dynamically imported module/i.test(text))return;
  recover();
});
try{
  // 自愈跳转带进来的临时参数，落地后清掉，保持地址栏干净
  if(/[?&]_r=/.test(window.location.search||'')){
    window.history.replaceState(null,'',window.location.pathname+window.location.hash);
  }
}catch(e){}
}catch(e){}})();`;

/**
 * 首帧同步脚本只在服务端输出，客户端 hydration 时返回 null。
 *
 * 原因：预览环境、浏览器扩展、运营商等会往 <head> 插入额外的内联 <script>，
 * React 会把它和这里的第一个 <script> 逐个对位比较，导致后续节点整体错位并抛出
 * hydration mismatch。客户端不渲染这些节点后，React 会把它们当作 <head> 单例里
 * 的额外节点直接跳过，脚本本身已由浏览器在解析期执行，行为不受影响。
 *
 * 这些脚本全部内联，<head> 里不再有同步外链：PageSpeed 的「渲染阻塞请求」
 * 之前除了样式表，还挂着 app-height.min.js（2.7 KiB）与 browser-check.js
 * （2.2 KiB）两条，每次首访都多两轮往返。脚本内容由 tooling/build-scripts.ts
 * 压缩后生成 src/scripts/inline-scripts.gen.ts，源码与注释留在 src/scripts/ 里。
 */
export function HeadScripts() {
  if (typeof window !== 'undefined') return null;

  return (
    <>
      {/* 自动化截图/预览环境立即关闭入场动画，避免截图停在透明首帧。 */}
      <script dangerouslySetInnerHTML={{ __html: PRELOAD_SKIP_SCRIPT }} />
      {/* chunk 加载失败自愈：必须最先注册，才能接住后面所有脚本与 chunk 的失败 */}
      <script dangerouslySetInnerHTML={{ __html: CHUNK_RECOVERY_SCRIPT }} />
      {/* 域名归一化：裸域和旧 GitHub 域名统一到 https://www，保留路径与查询参数。
          必须在业务 JS 前同步执行，避免裸域上的 PWA 注册和资源缓存落到另一个 origin。 */}
      <script dangerouslySetInnerHTML={{ __html: DOMAIN_NORMALIZE_SCRIPT }} />
      {/* 内核语法能力检测：360 等浏览器会伪造高版本 Chrome UA，服务端按 UA 放行后
          旧内核解析 ES2022 产物会抛 SyntaxError 导致页面白屏，
          这里在一切脚本之前实测语法能力，不达标立即跳转到版本过低页。
          必须同步：不达标浏览器应在新语法代码执行前被重定向。 */}
      <script dangerouslySetInnerHTML={{ __html: BROWSER_CHECK_SCRIPT }} />
      {/* 视口稳定性：实测 --app-height 并同步 html min-height，修复 iOS 主屏 PWA
          底部黑边；同时标记 ios-standalone。实测值会等样式表就绪后再写入，
          避免在解析期强制排版（Firefox 会因此报无样式内容闪烁）。
          必须同步：ios-standalone class 要在首帧绘制前就位，避免状态栏补偿闪一下。 */}
      <script dangerouslySetInnerHTML={{ __html: APP_HEIGHT_SCRIPT }} />
    </>
  );
}
