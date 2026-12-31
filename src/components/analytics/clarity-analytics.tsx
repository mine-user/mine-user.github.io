import { SITE_CLARITY_PROJECT_ID } from '@/config/site';

const CLARITY_PROJECT_ID_PATTERN = /^[a-z0-9]{6,}$/i;

/** 空闲回调的超时：设备一直忙也要把统计挂上，不能永久不加载 */
const IDLE_TIMEOUT_MS = 2500;
/** 没有 requestIdleCallback 时的兜底延迟 */
const FALLBACK_DELAY_MS = 1200;

/**
 * Microsoft Clarity 官方引导脚本。
 *
 * 冷启动路径上，这个第三方脚本要多付一次 DNS + TCP + TLS 握手（clarity.ms 与站点
 * 不同源），排队抢带宽会推迟首屏字体与首帧脚本。所以改成「load 之后空闲时」注入，
 * 并且用户一有交互就立刻注入，不会漏掉早期行为。
 *
 * 只在服务端初始 HTML 中输出，避免客户端 hydration 时插入额外 head 节点。
 */
export function ClarityAnalytics() {
  if (!CLARITY_PROJECT_ID_PATTERN.test(SITE_CLARITY_PROJECT_ID)) {
    return null;
  }

  const projectId = JSON.stringify(SITE_CLARITY_PROJECT_ID);

  const bootstrap = `(function (w, d, id) {
    var started = false;
    function start() {
      if (started) return;
      started = true;
      w.clarity = w.clarity || function () { (w.clarity.q = w.clarity.q || []).push(arguments); };
      var t = d.createElement('script');
      t.async = 1;
      t.src = 'https://www.clarity.ms/tag/' + id;
      (d.head || d.documentElement).appendChild(t);
    }
    function schedule() {
      if (w.requestIdleCallback) w.requestIdleCallback(start, { timeout: ${IDLE_TIMEOUT_MS} });
      else w.setTimeout(start, ${FALLBACK_DELAY_MS});
    }
    if (d.readyState === 'complete') schedule();
    else w.addEventListener('load', schedule, { once: true });
    ['pointerdown', 'keydown', 'scroll'].forEach(function (type) {
      w.addEventListener(type, start, { once: true, passive: true });
    });
  })(window, document, ${projectId});`;

  return (
    <script
      data-analytics="clarity"
      dangerouslySetInnerHTML={{ __html: bootstrap }}
    />
  );
}
