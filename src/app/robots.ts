import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/config/site';

// output: 'export'（GitHub Pages，见 next.config.ts 的静态导出开关）要求显式声明静态化
export const dynamic = 'force-static';

/**
 * 明确允许常见 AI 搜索、问答与抓取机器人。
 * 通配规则本身已经允许它们；单独分组用于避免后续误加全局 Disallow 时误伤 AI 搜索。
 * Google-Extended / Applebot-Extended 是 robots 产品令牌，不是独立 HTTP UA。
 */
const AI_CRAWL_AGENTS = [
  'OAI-SearchBot',
  'GPTBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'Bytespider',
  'meta-externalagent',
  'meta-webindexer',
  'Amazonbot',
  'Amzn-SearchBot',
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: '/api/',
      },
      {
        userAgent: [...AI_CRAWL_AGENTS],
        allow: '/',
        disallow: '/api/',
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
