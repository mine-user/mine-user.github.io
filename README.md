# 张文涛 · 个人主页

基于 **Next.js 16 + React 19 + TypeScript** 构建的独立个人主页。

- 线上地址：<https://www.zhang-wentao.tech>
- 仓库：<https://github.com/mine-user/mine-user.github.io>（Gitee 镜像：<https://gitee.com/mine-user/mine-user>）

## 功能特性

- **首页形象**：Live2D 看板形象（WebGL 检测 + SDK 动态加载）、视差背景、打字机式签名、全局自定义光标、首屏加载进度圈
- **联系表单**：react-hook-form + zod 校验，POST JSON Webhook 通知（自动适配飞书 / 钉钉 / 企微机器人，其余按通用 JSON 发送），带 IP 限流与蜜罐反滥用
- **打赏**：主站走微信支付 APIv3、支付宝 RSA2 聚合单码（`/pay` 收银台 + 回调验签 + Webhook 通知）；GitHub Pages 版改用聚合收款码（电脑端二维码、移动端识别环境跳转，纯静态）
- **PWA**：可安装、离线兜底页与静态资源预缓存（Serwist），适配 iOS 主屏幕与桌面 WCO
- **音乐胶囊**：右下角悬浮播放器，只播放本地曲库（`public/music/` 是 `bun run music:import` 从 `music-source/` 生成的目录，已 `.gitignore`；`dev`/`build` 前自动生成），不请求任何三方音乐平台，支持同步 LRC 歌词
- **统计**：Umami 自建统计（`SITE_ANALYTICS_ENABLED` 开关，当前关闭）；Vercel 部署时额外注入 Vercel Analytics / Speed Insights
- **SEO**：Metadata API、`robots.ts`、`sitemap.ts`、OG 分享图、JSON-LD 结构化数据、QQ 分享 Microdata
- **兼容兜底**：UA 过旧 307 跳转 `/browser-unsupported.html`（零 JS 提示页）；裸域 308 归一化到 www；CSP 与 DCDN 真实 IP 校验

## 技术栈

| 领域 | 选型 |
|------|------|
| 框架 | Next.js 16（App Router / Turbopack）· React 19 · TypeScript 5 |
| 样式 | Tailwind CSS v4 · tw-animate-css · normalize.css |
| 动画 / 交互 | motion · parallax-js · pixi.js（Live2D 渲染） |
| UI 组件 | Radix UI · lucide-react |
| 表单 | react-hook-form · @hookform/resolvers · zod |
| 通知 | 通用 HTTP Webhook · 飞书 / 钉钉 / 企微机器人协议适配 |
| 打赏 | qrcode · 微信支付 APIv3 / 支付宝 RSA2 · Pages 聚合收款码 |
| PWA | Serwist（`@serwist/turbopack`） |
| 运行时 | Bun 1.4.x（`vercel.json` 的 `bunVersion` 锁定；CI 固定 1.4.5，不再依赖 Node.js） |
| 部署 | Vercel 单源站 + 火山引擎 DCDN 境内加速 · GitHub Pages 静态导出 · GitHub Actions 自动发版 |

## 快速开始

```bash
# 未安装 Bun 时（Windows PowerShell）：irm https://bun.sh/install.ps1 | iex
bun install
cp .env.local.example .env.local   # 按需填入真实凭证（不填也能本地启动，相关功能自动禁用）
bun run dev                        # http://localhost:3000
```

类型检查、代码检查与生产构建：

```bash
bun run type:check        # tsc --noEmit
bun run lint              # eslint .
bun run build             # next build
bun run start             # next start
```

> `package.json` 的 scripts 都写成 `bun run --bun <bin>`：不带 `--bun` 时 Bun 会尊重 `node_modules/.bin` 里的
> `node` shebang 回落到 Node 执行，本机没装 Node 就直接失败。

## 环境变量

- 服务端统一通过 [`src/config/env.ts`](./src/config/env.ts) 的 `envStr()` / `envSet()` 读取（先 `trim` 再判空）；
  客户端只能看到 `NEXT_PUBLIC_*` 变量。密钥只放环境变量，**切勿提交真实值**。
- 模板见 [`.env.local.example`](./.env.local.example)；本地写 `.env.local`，线上配在 Vercel 环境变量或 GitHub Actions Secrets / Variables。
- 未配置某组凭据时，对应功能自动禁用或返回「未开通 / 未配置」，不影响其他功能。

### 通知 Webhook

| 变量 | 必填 | 说明 |
|------|------|------|
| `NOTIFY_WEBHOOK_URL` | 联系 / 打赏通知必填 | 接收 POST JSON 的地址（自建服务、n8n、Make、Zapier，或飞书 / 钉钉 / 企微群机器人） |
| `NOTIFY_WEBHOOK_FALLBACK_URL` | 否 | 主 Webhook 失败时，把失败事件（含原始 payload 与错误原因）POST 到这里 |
| `NOTIFY_WEBHOOK_SECRET` | 否 | 设置后请求携带 `Authorization: Bearer <secret>` |
| `NOTIFY_WEBHOOK_FALLBACK_SECRET` | 否 | 失败 Webhook 使用独立令牌；留空则复用 `NOTIFY_WEBHOOK_SECRET` |

### Pages 版留言直连（客户端可见）

GitHub Pages 没有服务端运行时，留言在 Pages 版改为由**浏览器直接 POST 到飞书自定义机器人 Webhook**（`open.feishu.cn` 返回 `Access-Control-Allow-Origin: *`，允许带 `Content-Type` 的跨域预检，前端直连可用；消息体复用服务端 `buildBotPayload`，格式与主站一致）。

| 变量 | 必填 | 说明 |
|------|------|------|
| `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` | Pages 版留言必填 | 飞书自定义机器人 Webhook 地址；未配置时 Pages 版留言保持禁用（提示「仅在主站可用」）。**会内联进公开 JS，地址等同公开** |
| `NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET` | 否 | 飞书机器人「签名校验」密钥；开启签名校验时必填，签名在浏览器内用 WebCrypto 计算。**同样会内联进公开 JS** |

> 安全提示：纯静态直连无法隐藏 Webhook 地址与签名密钥，建议在飞书机器人安全设置中开启「签名校验」+「自定义关键词」，**不要开启 IP 白名单**（访客 IP 不可控，开启后所有提交会被拒）。

### 微信支付（APIv3）

| 变量 | 必填 | 说明 |
|------|------|------|
| `WECHAT_MCH_ID` | 微信必填 | 商户号 |
| `WECHAT_APP_ID` | 微信必填 | AppID |
| `WECHAT_API_V3_KEY` | 微信必填 | 32 位 APIv3 密钥 |
| `WECHAT_CERT_SERIAL_NO` | 微信必填 | 商户 API 证书序列号 |
| `WECHAT_PRIVATE_KEY` | 微信必填 | `apiclient_key.pem` 内容，换行可写成 `\n` |
| `WECHAT_PUBLIC_KEY_ID` | 微信必填 | 微信支付公钥 ID（回调验签） |
| `WECHAT_PUBLIC_KEY` | 微信必填 | 微信支付公钥内容 |
| `WECHAT_APP_SECRET` | 微信内支付必填 | 公众号 AppSecret，用于微信内网页授权与 JSAPI 支付 |
| `WECHAT_NOTIFY_URL` | 否 | 自定义回调地址，默认按 `SITE_URL` 拼接 |

前 7 项全部配置后才视为微信渠道已开通。

### 支付宝（RSA2）

| 变量 | 必填 | 说明 |
|------|------|------|
| `ALIPAY_APP_ID` | 支付宝必填 | 应用 AppID |
| `ALIPAY_PRIVATE_KEY` | 支付宝必填 | 应用私钥（RSA2），换行可写成 `\n` |
| `ALIPAY_PUBLIC_KEY` | 支付宝必填 | 支付宝公钥，用于回调验签 |
| `ALIPAY_GATEWAY` | 否 | 默认 `https://openapi.alipay.com/gateway.do` |
| `ALIPAY_NOTIFY_URL` | 否 | 自定义回调地址，默认按 `SITE_URL` 拼接 |
| `ALIPAY_SELLER_ID` | 否 | 商户收款账号（sellerId，一般是商户邮箱）；填写后回调会校验卖家账号，挡住跨商户通知冒充 |

前三项全部配置后才视为支付宝渠道已开通。

### 订单签名与其他

| 变量 | 必填 | 说明 |
|------|------|------|
| `DONATION_ORDER_SECRET` | 否 | 无状态订单令牌 / openid Cookie 签名密钥（随机 32 位以上字符串）；留空时自动从 `WECHAT_PRIVATE_KEY`（优先）或 `ALIPAY_PRIVATE_KEY` 派生 |
| `DCDN_ORIGIN_SECRET` | 否 | 火山 DCDN 回源鉴权串（建议 `openssl rand -hex 32` 生成）；与 DCDN 控制台「回源 HTTP 请求头」`x-dcdn-origin-auth` 一致时，才信任 `x-dcdn-client-ip` 作为访客真实 IP（限流、微信下单 IP）。不配置时境内访客 IP 会被识别为 DCDN 节点 IP |
| `NEXT_ALLOWED_DEV_ORIGINS` | 否 | 本地 / 预览环境的 dev 来源白名单（逗号分隔），供 `next.config.ts` 的 `allowedDevOrigins` 使用 |

### 本地音乐

音乐胶囊改为纯本地曲库，不再读取任何三方音乐平台，也没有对应环境变量。把拥有版权或已授权再分发的音频、封面、歌词按**每首歌一个子文件夹**放入 `music-source/<歌曲>/`（约定见该目录 `README.md`）；`public/music/` 是生成目录（已 `.gitignore`，不随仓库提交），`bun run dev` / `bun run build` 前会自动执行 `bun run music:import` 生成清单与歌词映射，也可手动运行；详见「音乐胶囊」章节。

### 构建 / 部署变量（CI 或平台自动注入）

这些变量一般**不写入 `.env.local`**，由 GitHub Actions 或 Vercel 平台注入：

| 变量 | 注入方 | 说明 |
|------|--------|------|
| `NEXT_STATIC_EXPORT` | GitHub Actions（`main.yml` 设为 `1`） | 开启静态导出：`output: 'export'` + `trailingSlash` + `basePath` |
| `NEXT_PUBLIC_SITE_DEPLOY` | GitHub Actions（设为 `pages`） | 部署形态信号（客户端可见）；`pages` 时打赏改用聚合收款码、启用 Pages 版留言直连 Webhook |
| `NEXT_PUBLIC_BASE_PATH` | GitHub Actions（自定义域名设为空串） | 站点子路径前缀；未设置且处于静态导出时按 `GITHUB_REPOSITORY` 仓库名推导 |
| `BUILD_ID` | GitHub Actions（`github.sha`） | Next `generateBuildId` 与 SW 离线兜底页修订号 |
| `GITHUB_REPOSITORY` | GitHub Actions 内置 | 静态导出且未提供 `NEXT_PUBLIC_BASE_PATH` 时推导 basePath |
| `VERCEL` / `VERCEL_ENV` | Vercel 内置 | `VERCEL === '1'` 时注入 Vercel Analytics / Speed Insights，`VERCEL_ENV === 'production'` 记为 production |
| `NODE_ENV` | 框架 / 平台内置 | 区分开发与生产行为（如 Umami 仅在生产加载） |

### GitHub Actions Secrets / Variables

| 工作流 | 位置 | 名称 | 用途 |
|--------|------|------|------|
| `main.yml`（Pages 部署） | Environment `pages-build` → Secrets / Variables | `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`、`NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET`（可选） | Pages 版留言直连飞书机器人；**构建后内联进公开 JS，不是保密值** |
| `publish.yml`（自动发版） | 内置 `GITHUB_TOKEN`（`NPM_TOKEN` 复用） | — | 发布 `@mine-user/personal-site-nextjs` 到 GitHub Packages 并创建 GitHub Release |
| `publish.yml`（自动发版） | Repository secrets | `RELEASE_PAT`（必需） | 回写版本号提交用。仓库规则集不允许 `GITHUB_TOKEN` 直推 `main`，且规则集 bypass 不接受内置的 GitHub Actions App，只能用 PAT（所属账号需在规则集 bypass 名单内） |

## 站点配置（`src/config/site/`）

**公开信息进文件，密钥进环境变量**。`src/config/site` 会被客户端组件引用，切勿写入任何密钥。统一从 `@/config/site` 引入：

| 模块 | 导出 | 作用 |
|------|------|------|
| `identity.ts` | `SITE_URL`、`SITE_HOSTNAME`、`SITE_DOMAIN`、`SITE_WWW_REDIRECT`、`SITE_LANG`、`SITE_LOCALE`、`SITE_NAME`、`SITE_DESCRIPTION`、`SITE_KEYWORDS`、`SITE_SIGNATURE`、`SITE_AUTHOR_NAME`、`SITE_JOB_TITLE`、`SITE_JOB_TITLE_EN`、`SITE_KNOWS_ABOUT`、`ICP_NUMBER`、`ICP_LINK`、`SITE_COPYRIGHT_START`、`SITE_USER_AGENT`、`SITE_SOCIAL_LINKS` | 域名、语言、文案、备案、社交链接、版权起始年 |
| `seo.ts` | `SITE_TWITTER_HANDLE`、`SITE_SOCIAL_IMAGE_SIZE`、`SITE_APPLE_SPLASH_SCREENS` | 分享卡片尺寸与 Apple 启动图设备表（纯数据） |
| `assets.ts` | `SITE_FAVICON_PATH`、`SITE_ICON_192_PATH`、`SITE_SOCIAL_IMAGE`、`SITE_APPLE_TOUCH_ICONS`、`SITE_PWA_ICONS`、`SITE_PWA_SCREENSHOTS` | 资源 URL，全部来自构建产物；只被 metadata / manifest / sitemap 引用 |
| `analytics.ts` | `SITE_ANALYTICS_ENABLED`（当前 `false`）、`SITE_ANALYTICS_URL`、`SITE_ANALYTICS_WEBSITE_ID`、`SITE_ANALYTICS_DOMAINS` | Umami 统计开关与配置 |
| `donation.ts` | `DONATION_MIN_AMOUNT`、`DONATION_MAX_AMOUNT`、`DONATION_SUBJECT`、`DONATION_AGGREGATE_PAY_URL` | 打赏金额档位、订单标题与 Pages 版聚合收款码内容 |
| `cdn.ts` | `SITE_CDN_CACHE`、`SITE_DCDN_ORIGIN` | CDN 缓存头策略（SW / API）与 DCDN 回源头约定 |
| `contact.ts` | `CONTACT_WEBHOOK_URL`、`CONTACT_WEBHOOK_SECRET`、`CONTACT_WEBHOOK_ORIGIN` | Pages 版留言直连 Webhook（`NEXT_PUBLIC_CONTACT_WEBHOOK_*` 客户端可见）与 CSP `connect-src` 放行源站 |
| `pwa.ts` | `SITE_PWA` | SW 路径（`swUrl` / `staticExportSwUrl`）、`scope`、`offlineUrl`、迁移期旧 SW 清理清单、生命周期、`analyticsHostnames`、CSP 跨域白名单（`csp.script / frame / connectShared / connectSwOnly`） |
| `browser.ts` | `SITE_BROWSER_MINIMUMS`、`SITE_BROWSER_UNSUPPORTED_PATH` | 最低浏览器版本与版本过低提示页规范路径 `/browser-unsupported.html` |
| `music.ts` | `SITE_MUSIC`（`enabled`、`baseUrl`、`playlistFile`、`lyricsFile`）、`MusicTrack` | 本地曲库配置（当前 `baseUrl: '/music'`、`enabled: true`） |
| `export.ts` | `IS_STATIC_EXPORT`、`SITE_DEPLOY`、`IS_PAGES_DEPLOY`、`SITE_BASE_PATH`、`STATIC_API_PREFIX` | 部署形态判断（Pages 静态导出 / 主站 / 本地） |
| `index.ts` | 统一 re-export | 按主题聚合 |

`src/config/seo/metadata.ts` 负责 Next `metadata` / `viewport`、OG 与 QQ 分享 Microdata 装配；
`src/config/env.ts` 是服务端环境变量唯一入口。

## 功能模块

### 联系表单与通知

- 前端：`src/features/contact/`（react-hook-form + zod），主站提交到同源 `POST /api/contact`，带 IP 限流与蜜罐字段；GitHub Pages 版在配置了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` 后由浏览器直连飞书机器人 Webhook（经过同样的蜜罐校验，签名在浏览器内计算，见 `src/config/site/contact.ts`），未配置时保持禁用提示「留言功能仅在主站可用，请访问正式站点」。
- 服务端：`src/features/contact/server/` + `src/server/notify/`，按 Webhook 主机名自动识别飞书 / 钉钉 / 企微机器人协议，其余按通用 JSON POST；主地址失败时尝试 `NOTIFY_WEBHOOK_FALLBACK_URL`。

### 打赏

- **主站 / 本地**：首页弹窗校验金额并生成官方聚合收款码；手机端进入 `/pay` 收银台。收银台读取 `/api/donate/config` 后识别渠道：微信内置浏览器锁定微信 JSAPI、支付宝内锁定支付宝手机网站支付，其他浏览器展示已开通渠道。接口：`/api/donate/config`、`/api/donate/create`、`/api/donate/status`、`/api/donate/intent`、`/api/donate/cancel`、`/api/donate/notify`、`/api/donate/wechat/*`（微信网页授权）。启停渠道只需调整环境变量并重新部署；所有渠道都未开通时提示「打赏渠道暂未开通」。
- **GitHub Pages**：改用站长上传的聚合收款码（`DONATION_AGGREGATE_PAY_URL`），电脑端生成二维码、移动端按 UA 识别微信/支付宝并跳转，纯静态、零后端；到账由付款 App 提示，本站不做站内确认。

### 音乐胶囊（本地曲库）

- 曲库目录：`public/music/`（由 `bun run music:import` 从 `music-source/` 生成，已 `.gitignore`、不随仓库提交；`dev`/`build` 前自动生成，本地播放，不请求任何三方平台）：
  - `audio/` 音频（`.mp3` / `.m4a` / `.aac` / `.ogg` / `.wav` / `.flac`），文件名（不含扩展名）即曲目 ID；
  - `audio/<id>.json` 可选元数据 `{ "title", "artist", "album" }`；
  - `covers/` 同名封面（`.jpg` / `.jpeg` / `.png` / `.webp`）；
  - `lyrics/` 同名歌词 `<id>.lrc`；
  - `playlist.json` 曲目清单、`lyrics.json` 歌词映射（均由导入脚本生成，不要手改）。
- 导入器（`tooling/music/import-local.ts`）：把有授权的音频 / 歌词 / 封面 / 元数据按每首歌一个子文件夹放入 `music-source/<歌曲>/` 后运行 `bun run music:import`，脚本生成 `public/music/`（已 `.gitignore`，不随仓库提交；`dev`/`build` 前也会自动执行）；只扫描现有曲库可运行 `bun tooling/music/import-local.ts --scan`。脚本**不做任何网络请求**，也不抓取任何三方音乐平台音频。
- 播放器（`src/features/music/music-player.tsx`）：读取 `/music/playlist.json`（带 `SITE_BASE_PATH` 前缀）并用本地 `<audio>` 播放；歌词按 `lyrics.json` 的 `id -> LRC` 映射解析；本地文件缺失或格式不支持时提示并自动切换下一首。
- Service Worker：音频请求（`destination === 'audio'`）完全不经过 SW，交给浏览器原生缓存与 Range 请求处理。
- 常见问题：
  - 播放器不显示：确认 `SITE_MUSIC.enabled` 为 `true`、桌面宽度（≥640px）、`public/music/playlist.json` 非空且导入过音频。
  - 没声音 / 自动切歌：检查 `public/music/audio/` 下文件是否存在且浏览器支持该格式（推荐 `.mp3` / `.m4a`）。
  - 歌词不显示：确认 `public/music/lyrics/<id>.lrc` 与曲目 ID 同名且为有效 LRC 格式。

### PWA / Service Worker

- `src/app/service-worker/[path]/route.ts`：`createSerwistRoute` 构建期用 esbuild 编译 `src/app/sw.ts`，注入 `.next/static`（含字体、图标、启动图、Live2D 模型）与 `/offline-fallback.html/` 预缓存清单，从 `/service-worker/sw.js` 提供；Pages 版在 `main.yml` 中把 `sw.js` / `sw.js.map` 复制到 `out/` 根目录（`/sw.js`，避免 scope 被 `/service-worker/` 限制）。
- `src/app/offline-fallback.html/page.tsx`：离线兜底页，规范地址带尾斜杠 `/offline-fallback.html/`。
- `src/app/browser-unsupported.html/route.ts`：浏览器版本过低提示页（零 JS、零框架），规范地址 `/browser-unsupported.html`；`src/proxy.ts` 与 `src/scripts/browser-check.js` 共用 `SITE_BROWSER_UNSUPPORTED_PATH`。
- `src/config/site/pwa.ts` 的 `SITE_PWA` 是 SW 路径、预缓存、CSP 白名单的唯一数据源；`next.config.ts` 据此生成页面 CSP 与 SW CSP。
- `src/features/pwa/pwa-registration.tsx`：仅生产环境注册 SW，先清理旧 SW 注册与旧缓存。

### 统计

- **Umami**：`src/config/site/analytics.ts` 的 `SITE_ANALYTICS_ENABLED = false` 当前关闭——不加载 `script.js` / `recorder.js`、不输出 preconnect、CSP 与 SW 白名单也不放行 Umami 域名；`src/lib/umami.ts` 的 `initUmami` / `identifyUmami` / `trackEvent` / `captureException` 在禁用时直接返回。重新启用只需把开关改回 `true`。
- **Vercel Analytics / Speed Insights**：仅当 `process.env.VERCEL === '1'` 时注入（`src/app/layout.tsx`）。

### 安全与反滥用

- 页面 / SW 分层 CSP（`src/lib/csp.ts` + `SITE_PWA.csp`）；`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`、HSTS（`next.config.ts`）。
- 联系表单按客户端限流（`src/lib/http/rate-limit.ts`），`src/proxy.ts` 校验 `next-action` 格式。
- DCDN 回源 IP 校验：仅当 `x-dcdn-origin-auth` 与 `DCDN_ORIGIN_SECRET` 一致时信任 `x-dcdn-client-ip`（`src/lib/http/client-ip.ts`）。
- 支付回调验签（微信 APIv3 / 支付宝 RSA2）、订单无状态令牌签名、卖家账号校验。

## 项目结构

```
src/
├── app/                          # App Router 入口（api、service-worker、offline-fallback.html、browser-unsupported.html 均为路由契约）
├── assets/fonts/                 # 随源码打包的字体（构建后输出到 /_next/static/media）
├── components/
│   ├── ui/                       # 基础 UI 与跨 feature 通用组件
│   └── site-interaction/         # 全局交互守卫与自定义光标
├── config/
│   ├── env.ts                    # 服务端环境变量唯一入口
│   ├── seo/                      # Next Metadata / Viewport 装配
│   └── site/                     # 公开站点配置（identity / seo / assets / analytics / donation / cdn / pwa / browser / music / export）
├── features/                     # 按业务域组织：home / avatar / profile / contact / donate / music / pwa
├── hooks/                        # 通用 React hooks
├── lib/                          # 跨业务通用工具（http、logger、csp、umami、browser-support、utils 等）
├── server/                       # 服务端专用逻辑（notify Webhook 适配、dedupe）
├── scripts/                      # 首帧同步与兼容性脚本（构建为带 hash 的静态资源）
├── styles/                       # 全局样式
├── types/                        # 第三方模块类型补丁
└── vendor/                       # 内置应用依赖与 Live2D Core / 模型资源
music-source/                     # 本地音乐导入源目录（每首歌一个子文件夹：授权音频 / 歌词 / 封面 / 元数据，见目录内 README）
public/music/                     # 生成曲库（已 .gitignore：audio / covers / lyrics + playlist.json / lyrics.json）；favicon 在 src/assets/favicon.ico
tooling/
├── checks/                       # 校验脚本（vendor-contract 等）
├── music/                        # import-local.ts（本地音乐导入与清单生成）
├── postcss/                      # PostCSS 插件
└── vendor/                       # 内置依赖同步与检查脚本
.github/workflows/                # main.yml（Pages 部署）、publish.yml（自动发版）
next.config.ts · vercel.json · package.json · .env.local.example
```

## 部署与自动化

### 架构总览：Vercel 单源站 + 火山 DCDN 境内加速 + GitHub Pages 静态版

- **Vercel 单源站**：完整 Next.js 应用（含 `/api/*` 动态路由），全站只构建、部署一次。境内访客由 DNS 中国内地线路进入火山引擎 DCDN，DCDN 回源 Vercel；境外访客直连 Vercel。
- **GitHub Pages 静态导出**（`main.yml`）：`output: 'export'` 构建，无 `/api` 动态路由；打赏改用站长上传的聚合收款码（电脑端生成二维码、移动端识别环境跳转，纯静态、零后端）；留言在配置了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` 后由浏览器直连飞书机器人 Webhook（未配置则禁用）；音乐播放本地 `public/music/` 曲库。
- **自动发版**（`publish.yml`）：每次 push 到 `main` 自动递增版本、发布到 GitHub Packages（`@mine-user/personal-site-nextjs`）并创建 GitHub Release。

### Vercel 配置要点

- `vercel.json`：`bunVersion: "1.4.x"` + `installCommand: "bun install --frozen-lockfile"`；构建命令走 `package.json` 的 `build`。
- **不要写 `engines.node`**：会覆盖 `bunVersion`，导致构建告警、函数仍跑在 Node 上。
- 在 Settings → Environment Variables 配置上文「环境变量」中的服务端变量（Production / Preview / Development 都要覆盖）；Domains 绑定 `www.zhang-wentao.tech` 与裸域，回调地址按 `SITE_URL` 拼接。

### GitHub Pages 部署（`.github/workflows/main.yml`）

- 触发：push `main` / `workflow_dispatch`；`environment: pages-build`。
- 步骤：`bun install --frozen-lockfile` → `rm -rf src/app/api` → `bun run build`（环境变量 `NEXT_STATIC_EXPORT=1`、`NEXT_PUBLIC_SITE_DEPLOY=pages`、`NEXT_PUBLIC_BASE_PATH=''`、`NEXT_PUBLIC_CONTACT_WEBHOOK_URL`、`NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET`、`BUILD_ID=github.sha`）→ 复制 `out/service-worker/sw.js` 及 `.map` 到 `out/` 根目录 → `touch out/.nojekyll` → 上传并部署 Pages。
- 前置条件：仓库 Settings → Pages → Source 选择「GitHub Actions」；Pages 版打赏用聚合收款码，无需配置支付密钥；如需 Pages 版留言，配置 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`（飞书机器人地址）与可选的 `NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET`。

### 自动发版（`.github/workflows/publish.yml`）

- 触发：push `main` / `workflow_dispatch`（可选 `increment`：patch / minor / major）；`concurrency: main-release`。
- gate 作业跳过 HEAD 标题含 `[skip ci]` 或 `[skip release]` 的提交（版本号自动提交）。
- 版本规则：patch / minor 满 50 进位；计算新版本号时若 GitHub Packages 已存在则继续 +1（自愈）。
- 步骤：`bun install --frozen-lockfile` → `type:check` → `lint` → 写入 `npm.pkg.github.com` 凭证 → 校验 `RELEASE_PAT` → 计算版本 → 改写发布元数据（`name` → `@mine-user/personal-site-nextjs`，删除 `private`）→ `npm publish` → 回写版本号并推分支（`chore(release): vX.Y.Z [skip ci]`，用 `RELEASE_PAT` 推送，推送前 `fetch + rebase origin/main` 并重试 3 次）→ `gh release create`。
- 前置条件：Settings → Actions → General → Workflow permissions = Read and write；配置 secret `RELEASE_PAT`（classic PAT 需 `repo` + `workflow`，或 fine-grained 的 Contents: write），且该账号在仓库规则集 bypass 名单内 —— 规则集不允许 `GITHUB_TOKEN` 直推 `main`，bypass 也不能加内置的 GitHub Actions App。缺 `RELEASE_PAT` 时会在**发包前**失败，不会白烧一个不可回退的 GPR 版本号。

### 火山 DCDN 与 DNS 智能解析

- DNS 同一主机名分线路：中国内地线路 CNAME 到 DCDN 加速域名；其余线路与默认线路指向 Vercel（**默认线路必须指向 Vercel**，否则证书续期可能失败）。
- DCDN 配置：源站类型域名（Vercel CNAME 目标）、回源协议 HTTPS 443、回源 Host 与 SNI 均为 `www.zhang-wentao.tech`；回源 HTTP 请求头 `x-dcdn-client-ip = ${client_ip}`、`x-dcdn-origin-auth = <与 DCDN_ORIGIN_SECRET 相同>`；缓存规则「遵循源站」，`/api/*` 与 `/service-worker/sw.js` 设为不缓存；缓存键保留完整查询参数；开启智能压缩与动态加速。
- 生成回源鉴权串：`openssl rand -hex 32`，同时填入 Vercel 环境变量 `DCDN_ORIGIN_SECRET` 与 DCDN 回源头 `x-dcdn-origin-auth`。

## 验证清单

部署后逐项验证（把域名换成实际域名）：

```bash
# 1. 源站缓存头
curl -sI https://www.example.com/api/donate/config | grep -i "cache-control"   # 期望含 no-store
curl -sI https://www.example.com/service-worker/sw.js | grep -i "cache-control" # 期望 no-cache, no-store

# 2. 裸域补 www
curl -sI -H "Host: example.com" http://127.0.0.1:3000/ | grep -i "^HTTP\|^location"  # 期望 308 → https://www.example.com/

# 3. UA 兜底跳转不可被共享缓存
curl -sI -A "Mozilla/5.0 (Windows NT 6.1) Chrome/90.0 Safari/537.36" https://www.example.com/ | grep -i "^HTTP\|^location\|^cache-control"
# 期望：307 → /browser-unsupported.html，且 Cache-Control: no-store

# 4. SW 响应只有一个 CSP 头
curl -sI https://www.example.com/service-worker/sw.js | grep -ci "^content-security-policy:"   # 期望 1

# 5. 本地曲库清单
curl -s https://www.example.com/music/playlist.json | head -c 200
```

浏览器侧确认：DevTools → Application → Service Workers：`/service-worker/sw.js` 处于 Activated；Cache Storage 出现 Serwist 预缓存与 `/offline-fallback.html/`；断网刷新首页仍能渲染、未缓存路由显示兜底页；音乐胶囊在桌面宽度可显示、播放、切歌与显示歌词；旧 UA 访问被 307 到 `/browser-unsupported.html`。

## 常见问题

- **Webhook 返回 502**：检查 `NOTIFY_WEBHOOK_URL` 是否可访问、是否在 8 秒内返回 2xx。
- **Live2D 不显示**：确认 `src/vendor/live2d/assets/` 已完整构建，浏览器支持 WebGL。
- **打赏下单 502**：检查密钥格式（`\n` 是否还原）、证书序列号、AppID 与商户号绑定、`ALIPAY_SELLER_ID` 是否与收款账号一致。
- **改了配置不生效**：`src/config/site/` 在构建期求值，需要重新部署；境内还要等 DCDN 缓存过期或手动刷新。
- **Umami 没有数据**：`SITE_ANALYTICS_ENABLED` 当前为 `false`（刻意关闭）；改成 `true` 并重新部署后才会加载统计脚本。
- **音乐胶囊不显示 / 没声音**：
  - 不显示：确认 `SITE_MUSIC.enabled` 为 `true`、桌面宽度（≥640px），且 `public/music/playlist.json` 非空（把有授权的歌曲放入 `music-source/<歌曲>/` 后执行 `bun run music:import`；`dev`/`build` 前会自动执行）。
  - 没声音 / 自动切歌：检查 `public/music/audio/` 下音频是否存在、格式是否被浏览器支持（推荐 mp3/m4a）；本地文件缺失会提示并自动跳过。
- **Pages 与主站行为差异**：Pages 没有 `/api/*` 动态路由，打赏改用聚合收款码（电脑端二维码、移动端识别环境跳转，无站内自动到账确认）；主站保留官方微信/支付宝收银台与自动确认；留言在配置了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` 时由浏览器直连飞书机器人 Webhook，未配置则禁用；音乐在两处都播放本地 `public/music/` 曲库。
- **Pages 版留言提交失败**：先看弹窗里的提示（已映射飞书错误码：`19001` 地址无效、`19021` 签名校验失败、`19022` IP 白名单拦截、`19024` 关键词不匹配）；再检查 Actions 的 Pages 构建是否注入了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`（构建期求值，改完变量需重新运行 `main.yml`）；若返回 `NETWORK_ERROR`，确认浏览器未被广告拦截器或 CSP 拦住 `https://open.feishu.cn`。

### CDN 缓存与分流

| 现象 | 排查方向 |
|------|----------|
| 境内访问 421 / 404 / 证书错误 | DCDN 回源 Host 与 SNI 必须是 `www.zhang-wentao.tech`；源站填 Vercel CNAME 目标，协议 HTTPS |
| 境内页面内容滞后于境外 | DCDN 缓存了 HTML：检查缓存规则为「遵循源站」，不要对 `/*` 设强制 TTL |
| `/service-worker/sw.js` 命中缓存，新版本推不下去 | 确认响应头是 `no-cache, no-store`；DCDN 对该路径加「不缓存」兜底规则 |
| 境内限流误伤 / 微信下单 IP 是节点 IP | `DCDN_ORIGIN_SECRET` 未配置或与回源头不一致，或缺少 `x-dcdn-client-ip: ${client_ip}` |
| Vercel 证书续期失败 | DNS 默认线路必须指向 Vercel，不能也指向 DCDN |
| 明明是新浏览器却被「版本过低」拦住 | 点兜底页底部「仍要继续访问」（`?browser-check-continue=1`，`proxy.ts` 种会话 Cookie 放行）；大量误判需调 `SITE_BROWSER_MINIMUMS` 或补 `browser-support.ts` 的 UA 解析 |
| 支付回调异常 | `proxy.ts` 的 matcher 已排除 `/api/*`；DCDN 对 `/api/*` 不缓存；回调地址按 `SITE_URL` 拼接 |
| DNS 改了不生效 | 免费版 TTL 最小 600 秒，等待至少 10 分钟再复核 |

## 许可协议

- **站点代码**：BSD-3-Clause License，详见 [LICENSE](LICENSE)
- **站点内容**：文字、图片、设计素材等采用 CC BY-NC 4.0，详见 [licenses/CONTENT-LICENSE.txt](licenses/CONTENT-LICENSE.txt)

代码与内容使用不同协议。二次使用、转载或商用前请分别查看对应协议条款。
