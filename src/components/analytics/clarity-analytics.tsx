import { SITE_CLARITY_PROJECT_ID } from '@/config/site';

const CLARITY_PROJECT_ID_PATTERN = /^[a-z0-9]{6,}$/i;

/**
 * Microsoft Clarity 官方引导脚本。
 *
 * 外链脚本由 Clarity 自身以 async 方式加载，不会阻塞首屏解析；
 * 仅在服务端初始 HTML 中输出，避免客户端 hydration 时插入额外 head 节点。
 */
export function ClarityAnalytics() {
  if (!CLARITY_PROJECT_ID_PATTERN.test(SITE_CLARITY_PROJECT_ID)) {
    return null;
  }

  const projectId = JSON.stringify(SITE_CLARITY_PROJECT_ID);
  const bootstrap = `(function(c,l,a,r,i,t,y){
    c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
    t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i+"?ref=bwt";
    y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
  })(window, document, "clarity", "script", ${projectId});`;

  return (
    <script
      data-analytics="clarity"
      dangerouslySetInnerHTML={{ __html: bootstrap }}
    />
  );
}
