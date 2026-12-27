## 站点配置模块（`src/config/site/`）

统一从 `@/config/site` 引入：

| 模块 | 导出 | 作用 |
| --- | --- | --- |
| `identity.ts` | `SITE_URL`、`SITE_LANG`、`SITE_LOCALE`、`SITE_NAME`、`SITE_DESCRIPTION`、`SITE_JOB_TITLE`、`SITE_KEYWORDS`、`SITE_KNOWS_ABOUT`、`SITE_SIGNATURE`、`SITE_AUTHOR_NAME`、`SITE_COPYRIGHT_START`、`SITE_SOCIAL_LINKS` | 域名、语言、文案、备案、社交链接、版权起始年 |
| `seo.ts` | `SITE_TWITTER_HANDLE`、`SITE_SOCIAL_IMAGE_SIZE`、`SITE_APPLE_SPLASH_SCREENS`、`getAppleSplashMediaQueries`、`getLargestAppleSplashScreen` | 分享卡尺寸、Apple 启动图设备表，以及旧 iOS 精确查询、iOS 26+ 无高度查询、无方向宽度/像素比查询、方向兜底和通用启动图生成 |
| `assets.ts` | `SITE_FAVICON_PATH`、`SITE_ICON_192_PATH`、`SITE_SOCIAL_IMAGE`、`SITE_APPLE_TOUCH_ICONS`、`SITE_PWA_ICONS`、`SITE_PWA_SCREENSHOTS` | 资源 URL，全部来自构建产物，只被 metadata / manifest / sitemap 引用 |
| `contact.ts` | `CONTACT_WEBHOOK_URL`、`CONTACT_WEBHOOK_SECRET`、`CONTACT_WEBHOOK_BASE_URL`、`CONTACT_WEBHOOK_AUTH_HEADER`、`CONTACT_WEBHOOK_SECRET` | 留言直连与 CSP `connect-src` 放行源站 |
| `pwa.ts` | `SITE_PWA` | SW 路径（`staticExportSwUrl`）、`scope`、`offlineUrl`、旧 SW 清理清单、生命周期、CSP 跨域白名单 |
| `browser.ts` | `SITE_BROWSER_MINIMUMS`、`SITE_BROWSER_UNSUPPORTED_PATH` | 最低浏览器版本与提示页路径 `/browser-unsupported.html` |
