# 张文涛 · 个人主页

基于 **Next.js 16 + React 19 + TypeScript** 构建的独立个人主页。

- 线上地址：<https://www.zhang-wentao.tech>
- 仓库：<https://github.com/mine-user/mine-user.github.io>（Gitee 镜像：<https://gitee.com/mine-user/mine-user>）

## 功能特性

- **首页形象**：Live2D 看板形象（WebGL 检测 + SDK 动态加载）、视差背景、打字机式签名、全局自定义光标、首屏加载进度圈
- **联系表单**：react-hook-form + zod 校验，POST JSON Webhook 通知（自动适配飞书 / 钉钉 / 企微机器人，其余按通用 JSON 发送），带 IP 限流与蜜罐反滥用
- **打赏**：微信支付 APIv3、支付宝 RSA2 聚合单码；弹窗只生成收款码，`/pay` 收银台识别微信 / 支付宝环境与已开通渠道；无状态订单令牌、回调验签并 Webhook 通知站长
- **PWA**：可安装、离线兜底页与静态资源预缓存（Serwist），适配 iOS 主屏幕与桌面 WCO
- **音乐胶囊**：右下角悬浮播放器，对接网易云音乐在线歌单（主站服务端实时解析，Pages 版读取定时快照），支持同步 LRC 歌词；配置 VIP 账号 Cookie 后可播放会员曲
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
| 打赏 | qrcode · 微信支付 APIv3 / 支付宝 RSA2 |
| PWA | Serwist（`@serwist/turbopack`） |
| 运行时 | Bun 1.4.x（`vercel.json` 的 `bunVersion` 锁定；CI 固定 1.4.5，不再依赖 Node.js） |
| 部署 | Vercel 单源站 + 火山引擎 DCDN 境内加速 · GitHub Pages 静态导出 · GitHub Actions 自动发版 / 音乐快照 |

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

### 网易云音乐

项目内直连网易云音乐（eapi / weapi 加密，无需单独部署 API 服务）；登录实现对齐
[MFC-Creations/NeteaseCloudMusicApi](https://github.com/MFC-Creations/NeteaseCloudMusicApi)。

| 变量 | 必填 | 说明 |
|------|------|------|
| `NETEASE_COOKIE` | 推荐 | 登录 Cookie（`MUSIC_U=...; __csrf=...`）。浏览器登录 `music.163.com` 后从请求头复制；设置后跳过账号登录，**会员曲需要 VIP 账号的 Cookie** |
| `NETEASE_USER` | 可选 | 网易云账号（手机号或邮箱）；手机号走 weapi `/weapi/w/login/cellphone`，邮箱走 eapi `/eapi/w/login` |
| `NETEASE_PASSWORD` | 可选 | 账号密码（明文，内部做 MD5，不落盘、不写日志） |
| `NETEASE_COUNTRY_CODE` | 可选 | 手机号登录国家码，默认 `86` |
| `NETEASE_REAL_IP` | 可选 | 显式指定国内 IPv4（经 `X-Real-IP` / `X-Forwarded-For` 发送），优先级高于随机国内 IP；非法值会被忽略 |
| `ENABLE_RANDOM_CN_IP` | 可选 | 默认 `true`；按 `src/features/music/server/data/china-ip-ranges.json` 的 CIDR 权重随机生成国内 IP（进程内固定，`-460` 风控时自动换 IP 重试）；设 `false` 使用服务器真实出口 IP |

> 密码登录易触发网易风控（`8821` 行为验证码、`8810` 环境风险、`502` 请切换登录方式）。登录失败会自动回退游客态并进入
> 60 秒冷却；推荐直接配置 `NETEASE_COOKIE`。云端 CI（GitHub Actions）尤其如此。

### 构建 / 部署变量（CI 或平台自动注入）

这些变量一般**不写入 `.env.local`**，由 GitHub Actions 或 Vercel 平台注入：

| 变量 | 注入方 | 说明 |
|------|--------|------|
| `NEXT_STATIC_EXPORT` | GitHub Actions（`main.yml` 设为 `1`） | 开启静态导出：`output: 'export'` + `trailingSlash` + `basePath` |
| `NEXT_PUBLIC_SITE_DEPLOY` | GitHub Actions（设为 `pages`） | 部署形态信号（客户端可见）；`pages` 时前端读取 `public/music-data/*.json` 快照并静态化捐赠渠道配置 |
| `NEXT_PUBLIC_BASE_PATH` | GitHub Actions（自定义域名设为空串） | 站点子路径前缀；未设置且处于静态导出时按 `GITHUB_REPOSITORY` 仓库名推导 |
| `BUILD_ID` | GitHub Actions（`github.sha`） | Next `generateBuildId` 与 SW 离线兜底页修订号 |
| `GITHUB_REPOSITORY` | GitHub Actions 内置 | 静态导出且未提供 `NEXT_PUBLIC_BASE_PATH` 时推导 basePath |
| `VERCEL` / `VERCEL_ENV` | Vercel 内置 | `VERCEL === '1'` 时注入 Vercel Analytics / Speed Insights，`VERCEL_ENV === 'production'` 记为 production |
| `NODE_ENV` | 框架 / 平台内置 | 区分开发与生产行为（如 Umami 仅在生产加载） |

### GitHub Actions Secrets / Variables

| 工作流 | 位置 | 名称 | 用途 |
|--------|------|------|------|
| `main.yml`（Pages 部署） | Environment `pages-build` → Secrets | `WECHAT_MCH_ID`、`WECHAT_APP_ID`、`WECHAT_API_V3_KEY`、`WECHAT_CERT_SERIAL_NO`、`WECHAT_PRIVATE_KEY`、`WECHAT_PUBLIC_KEY_ID`、`WECHAT_PUBLIC_KEY`、`WECHAT_APP_SECRET`、`ALIPAY_APP_ID`、`ALIPAY_PRIVATE_KEY`、`ALIPAY_PUBLIC_KEY` | 构建期生成 `out/api/donate/config.json`（只输出渠道是否开通的布尔开关，密钥值不写入产物） |
| `main.yml` | Environment `pages-build` → Secrets / Variables | `NETEASE_REAL_IP`、`ENABLE_RANDOM_CN_IP`（默认 `true`） | 构建期国内 IP 注入校验（`[ip-check]`） |
| `main.yml`（Pages 部署） | Environment `pages-build` → Secrets / Variables | `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`、`NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET`（可选） | Pages 版留言直连飞书机器人；**构建后内联进公开 JS，不是保密值** |
| `music-snapshot.yml`（音乐快照） | Environment `music-snapshot` → Secrets / Variables（同名时 Secrets 优先） | `NETEASE_USER`、`NETEASE_PASSWORD`、`NETEASE_COOKIE`、`NETEASE_REAL_IP`、`NETEASE_COUNTRY_CODE`、`ENABLE_RANDOM_CN_IP` | 每 15 分钟拉取歌单 / 播放直链 / 歌词快照；**会员曲需要 VIP 账号凭据** |
| `publish.yml`（自动发版） | 内置 `GITHUB_TOKEN`（`NPM_TOKEN` 复用） | — | 发布 `@mine-user/personal-site-nextjs` 到 GitHub Packages 并创建 GitHub Release |

> `music-snapshot.yml` 声明了 `permissions: contents: write` 与 `actions: write`：快照推送后用
> `gh workflow run main.yml` 主动触发 Pages 重建（`GITHUB_TOKEN` 推送的提交不会自动触发其他 workflow）。

## 站点配置（`src/config/site/`）

**公开信息进文件，密钥进环境变量**。`src/config/site` 会被客户端组件引用，切勿写入任何密钥。统一从 `@/config/site` 引入：

| 模块 | 导出 | 作用 |
|------|------|------|
| `identity.ts` | `SITE_URL`、`SITE_HOSTNAME`、`SITE_DOMAIN`、`SITE_WWW_REDIRECT`、`SITE_LANG`、`SITE_LOCALE`、`SITE_NAME`、`SITE_DESCRIPTION`、`SITE_KEYWORDS`、`SITE_SIGNATURE`、`SITE_AUTHOR_NAME`、`SITE_JOB_TITLE`、`SITE_JOB_TITLE_EN`、`SITE_KNOWS_ABOUT`、`ICP_NUMBER`、`ICP_LINK`、`SITE_COPYRIGHT_START`、`SITE_USER_AGENT`、`SITE_SOCIAL_LINKS` | 域名、语言、文案、备案、社交链接、版权起始年 |
| `seo.ts` | `SITE_TWITTER_HANDLE`、`SITE_SOCIAL_IMAGE_SIZE`、`SITE_APPLE_SPLASH_SCREENS` | 分享卡片尺寸与 Apple 启动图设备表（纯数据） |
| `assets.ts` | `SITE_ICON_192_PATH`、`SITE_SOCIAL_IMAGE`、`SITE_APPLE_TOUCH_ICONS`、`SITE_PWA_ICONS`、`SITE_PWA_SCREENSHOTS` | 资源 URL，全部来自构建产物；只被 metadata / manifest / sitemap 引用 |
| `analytics.ts` | `SITE_ANALYTICS_ENABLED`（当前 `false`）、`SITE_ANALYTICS_URL`、`SITE_ANALYTICS_WEBSITE_ID`、`SITE_ANALYTICS_DOMAINS` | Umami 统计开关与配置 |
| `donation.ts` | `DONATION_MIN_AMOUNT`、`DONATION_MAX_AMOUNT`、`DONATION_SUBJECT` | 打赏金额档位与订单标题 |
| `cdn.ts` | `SITE_CDN_CACHE`、`SITE_DCDN_ORIGIN` | CDN 缓存头策略（SW / API）与 DCDN 回源头约定 |
| `contact.ts` | `CONTACT_WEBHOOK_URL`、`CONTACT_WEBHOOK_SECRET`、`CONTACT_WEBHOOK_ORIGIN` | Pages 版留言直连 Webhook（`NEXT_PUBLIC_CONTACT_WEBHOOK_*` 客户端可见）与 CSP `connect-src` 放行源站 |
| `pwa.ts` | `SITE_PWA` | SW 路径（`swUrl` / `staticExportSwUrl`）、`scope`、`offlineUrl`、迁移期旧 SW 清理清单、生命周期、`analyticsHostnames`、CSP 跨域白名单（`csp.script / frame / connectShared / connectSwOnly`） |
| `browser.ts` | `SITE_BROWSER_MINIMUMS`、`SITE_BROWSER_UNSUPPORTED_PATH` | 最低浏览器版本与版本过低提示页规范路径 `/browser-unsupported.html` |
| `music.ts` | `SITE_MUSIC`（`enabled`、`playlistId`、`quality`）、`MusicTrack`、`MusicQuality` | 网易云歌单配置（当前 `playlistId: '577991289'`、`quality: 'exhigh'`、`enabled: true`） |
| `export.ts` | `IS_STATIC_EXPORT`、`SITE_DEPLOY`、`IS_PAGES_DEPLOY`、`SITE_BASE_PATH`、`STATIC_API_PREFIX` | 部署形态判断（Pages 静态导出 / 主站 / 本地） |
| `index.ts` | 统一 re-export | 按主题聚合 |

`src/config/seo/metadata.ts` 负责 Next `metadata` / `viewport`、OG 与 QQ 分享 Microdata 装配；
`src/config/env.ts` 是服务端环境变量唯一入口。

## 功能模块

### 联系表单与通知

- 前端：`src/features/contact/`（react-hook-form + zod），主站提交到同源 `POST /api/contact`，带 IP 限流与蜜罐字段；GitHub Pages 版在配置了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` 后由浏览器直连飞书机器人 Webhook（经过同样的蜜罐校验，签名在浏览器内计算，见 `src/config/site/contact.ts`），未配置时保持禁用提示「留言功能仅在主站可用，请访问正式站点」。
- 服务端：`src/features/contact/server/` + `src/server/notify/`，按 Webhook 主机名自动识别飞书 / 钉钉 / 企微机器人协议，其余按通用 JSON POST；主地址失败时尝试 `NOTIFY_WEBHOOK_FALLBACK_URL`。

### 打赏

- 首页弹窗只校验金额并生成聚合收款码；手机端直接进入 `/pay` 收银台。
- 收银台读取 `/api/donate/config` 后识别渠道：微信内置浏览器锁定微信 JSAPI、支付宝内锁定支付宝手机网站支付，其他浏览器展示已开通渠道。
- 接口：`/api/donate/config`、`/api/donate/create`、`/api/donate/status`、`/api/donate/intent`、`/api/donate/cancel`、`/api/donate/notify`、`/api/donate/wechat/*`（微信网页授权）。
- 启停渠道只需调整环境变量并重新部署；所有渠道都未开通时提示「打赏渠道暂未开通」。

### 音乐胶囊（网易云音乐）

- **服务端解析**（`src/features/music/server/netease-api.ts`、`netease-crypto.ts`、`netease-data.ts`）：
  - 鉴权：`NETEASE_COOKIE` 优先；否则用 `NETEASE_USER` + `NETEASE_PASSWORD` 登录（手机号走 weapi `/weapi/w/login/cellphone`，邮箱走 eapi `/eapi/w/login`）。Cookie 进程内缓存，`301/302` 自动重登；登录失败回退游客态并冷却 60 秒。
  - 网络风控：默认 `ENABLE_RANDOM_CN_IP=true`，按 `data/china-ip-ranges.json` 的 CIDR 权重生成随机国内 IP（避开网络 / 广播地址）经 `X-Real-IP` / `X-Forwarded-For` 发送；`NETEASE_REAL_IP` 可显式覆盖；遇到 `-460` 风控自动换 IP 重试一次。
  - 播放直链：`song/enhance/player/url/v1` → legacy `song/enhance/player/url`，按音质逐级降级；仍失败时用公开外链 `music.163.com/song/media/outer/url?id=<id>.mp3` 兜底（仅免费曲可用）；请求超时 10 秒。
  - `deviceId` 自动随机生成 52 位大写十六进制，不再内置设备列表。
- **同源接口**（主站 / 本地，服务端实时解析）：
  - `GET /api/music/playlist` — 歌单曲目（id / 标题 / 歌手 / 封面），边缘缓存 1 小时
  - `GET /api/music/play?id=...` — 解析播放直链，按客户端限流（每分钟 30 次），边缘缓存 30 分钟
  - `GET /api/music/lyric?id=...` — LRC 歌词，边缘缓存 24 小时
- **Pages 静态快照**（`tooling/pages-export/music-snapshot.ts` + `.github/workflows/music-snapshot.yml`）：
  - `public/music-data/playlist.json` 歌单曲目；`play-urls.json` 播放直链（登录态解析的真实 CDN 直链，有效期约 26~28 分钟，解析失败回退公开外链）；`lyrics.json` 歌词。
  - 工作流每 **15 分钟**刷新一次以保持直链新鲜；提交信息带 `[skip release]` 跳过 Auto Release 发版；推送后调用 `gh workflow run main.yml` 主动触发 Pages 重建。
  - 前端（`src/features/music/music-player.tsx`）：Pages 版读快照，请求带 `?t=` 绕过 DCDN 缓存；直链带 14 位过期时间戳，过期或播放失败时按「强制刷新快照 → 公开外链 → 自动切歌」重试。
  - **会员曲**需要 `music-snapshot` environment 配置 **VIP 账号**的 `NETEASE_COOKIE`（或账号密码）；主站 `/api/music/play` 实时解析同样依赖该 VIP 凭据。没有 VIP 凭据时会员曲会回退公开外链（302 `/404`）并被跳过。
- **Service Worker**：音频与 `*.126.net` 请求不经过 SW（包装 `defaultCache` 与自定义规则的 matcher 排除），避免 206 缓存问题与控制台报错。
- 常见问题：
  - 播放器不显示：确认 `SITE_MUSIC.enabled` 为 `true`、`playlistId` 是合法纯数字、桌面宽度（≥640px）、歌单非空。
  - 歌曲加载失败：先确认已配置网易云凭据；若登录报 `8821` / `8810` / `502`，改用 `NETEASE_COOKIE`；歌单含 VIP / 下架曲时自动跳过。
  - 歌词不显示：部分曲目暂无同步歌词，播放器提示「这首歌暂时没有同步歌词」。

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
- 联系表单与音乐接口按客户端限流（`src/lib/http/rate-limit.ts`），`src/proxy.ts` 校验 `next-action` 格式。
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
public/music-data/                # Pages 版音乐快照（playlist.json / play-urls.json / lyrics.json）
tooling/
├── checks/                       # 校验脚本（vendor-contract 等）
├── pages-export/                 # generate-static-api.ts（Pages 捐赠渠道开关）、music-snapshot.ts（音乐快照）
├── postcss/                      # PostCSS 插件
└── vendor/                       # 内置依赖同步与检查脚本
.github/workflows/                # main.yml（Pages 部署）、music-snapshot.yml（音乐快照）、publish.yml（自动发版）
next.config.ts · vercel.json · package.json · .env.local.example
```

## 部署与自动化

### 架构总览：Vercel 单源站 + 火山 DCDN 境内加速 + GitHub Pages 静态版

- **Vercel 单源站**：完整 Next.js 应用（含 `/api/*` 动态路由），全站只构建、部署一次。境内访客由 DNS 中国内地线路进入火山引擎 DCDN，DCDN 回源 Vercel；境外访客直连 Vercel。
- **GitHub Pages 静态导出**（`main.yml`）：`output: 'export'` 构建，无 `/api` 动态路由；打赏下单等需要服务端的能力不可用（仅静态化捐赠渠道开关 `out/api/donate/config.json`）；留言在配置了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` 后由浏览器直连飞书机器人 Webhook（未配置则禁用）；音乐读 `public/music-data/*.json` 快照。
- **自动发版**（`publish.yml`）：每次 push 到 `main` 自动递增版本、发布到 GitHub Packages（`@mine-user/personal-site-nextjs`）并创建 GitHub Release。
- **音乐快照**（`music-snapshot.yml`）：每 15 分钟刷新歌单 / 播放直链 / 歌词快照，提交后主动触发 Pages 重建。

### Vercel 配置要点

- `vercel.json`：`bunVersion: "1.4.x"` + `installCommand: "bun install --frozen-lockfile"`；构建命令走 `package.json` 的 `build`。
- **不要写 `engines.node`**：会覆盖 `bunVersion`，导致构建告警、函数仍跑在 Node 上。
- 在 Settings → Environment Variables 配置上文「环境变量」中的服务端变量（Production / Preview / Development 都要覆盖）；Domains 绑定 `www.zhang-wentao.tech` 与裸域，回调地址按 `SITE_URL` 拼接。

### GitHub Pages 部署（`.github/workflows/main.yml`）

- 触发：push `main` / `workflow_dispatch`；`environment: pages-build`。
- 步骤：`bun install --frozen-lockfile` → 校验国内 IP 注入 → `rm -rf src/app/api` → `bun run build`（环境变量 `NEXT_STATIC_EXPORT=1`、`NEXT_PUBLIC_SITE_DEPLOY=pages`、`NEXT_PUBLIC_BASE_PATH=''`、`NEXT_PUBLIC_CONTACT_WEBHOOK_URL`、`NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET`、`BUILD_ID=github.sha`）→ `bun tooling/pages-export/generate-static-api.ts`（写入 `out/api/donate/config.json`）→ 复制 `out/service-worker/sw.js` 及 `.map` 到 `out/` 根目录 → `touch out/.nojekyll` → 上传并部署 Pages。
- 前置条件：仓库 Settings → Pages → Source 选择「GitHub Actions」；在 `pages-build` environment（或仓库）配置 11 个捐赠 Secrets 与可选 `NETEASE_REAL_IP` / `ENABLE_RANDOM_CN_IP`；如需 Pages 版留言，再配置 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`（飞书机器人地址）与可选的 `NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET`。

### 音乐快照（`.github/workflows/music-snapshot.yml`）

- 触发：cron `*/15 * * * *` / `workflow_dispatch`；`environment: music-snapshot`；`concurrency: music-snapshot`。
- 权限：`contents: write`、`actions: write`。
- 步骤：checkout（`fetch-depth: 0`）→ 安装 Bun 1.4.5 → `bun install --frozen-lockfile` → 校验国内 IP 注入（打印 `[ip-check]` 日志）→ `bun tooling/pages-export/music-snapshot.ts`（写 `public/music-data/*.json`）→ 有变化才提交（`chore(music): refresh NetEase music snapshot [skip release]`），推送前 `fetch + rebase origin/main` 并重试 3 次 → 推送成功后 `gh workflow run main.yml --ref main` 触发 Pages 重建。
- 配置路径：Settings → Environments → `music-snapshot` → Secrets/Variables 添加 `NETEASE_USER`、`NETEASE_PASSWORD`（或 `NETEASE_COOKIE`，**需为 VIP 账号**才能生成会员曲直链）、可选 `NETEASE_COUNTRY_CODE`、`NETEASE_REAL_IP`、`ENABLE_RANDOM_CN_IP`。

### 自动发版（`.github/workflows/publish.yml`）

- 触发：push `main` / `workflow_dispatch`（可选 `increment`：patch / minor / major）；`concurrency: main-release`。
- gate 作业跳过 HEAD 标题含 `[skip ci]` 或 `[skip release]` 的提交（版本号自动提交 / 音乐快照自动提交）。
- 版本规则：patch / minor 满 50 进位；计算新版本号时若 GitHub Packages 已存在则继续 +1（自愈）。
- 步骤：`bun install --frozen-lockfile` → `type:check` → `lint` → 写入 `npm.pkg.github.com` 凭证 → 计算版本 → 改写发布元数据（`name` → `@mine-user/personal-site-nextjs`，删除 `private`）→ `npm publish` → 回写版本号并推分支（`chore(release): vX.Y.Z [skip ci]`，推送前 `fetch + rebase origin/main` 并重试 3 次）→ `gh release create`。
- 前置条件：Settings → Actions → General → Workflow permissions = Read and write；`main` 若开分支保护需放行 `GITHUB_TOKEN` 推送。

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

# 5. 音乐接口（主站）
curl -s https://www.example.com/api/music/playlist | head -c 200
curl -s "https://www.example.com/api/music/play?id=2163210456" | head -c 200
curl -s "https://www.example.com/api/music/lyric?id=2163210456" | head -c 200
```

浏览器侧确认：DevTools → Application → Service Workers：`/service-worker/sw.js` 处于 Activated；Cache Storage 出现 Serwist 预缓存与 `/offline-fallback.html/`；断网刷新首页仍能渲染、未缓存路由显示兜底页；音乐胶囊在桌面宽度可显示、播放、切歌与显示歌词；旧 UA 访问被 307 到 `/browser-unsupported.html`。

## 常见问题

- **Webhook 返回 502**：检查 `NOTIFY_WEBHOOK_URL` 是否可访问、是否在 8 秒内返回 2xx。
- **Live2D 不显示**：确认 `src/vendor/live2d/assets/` 已完整构建，浏览器支持 WebGL。
- **打赏下单 502**：检查密钥格式（`\n` 是否还原）、证书序列号、AppID 与商户号绑定、`ALIPAY_SELLER_ID` 是否与收款账号一致。
- **改了配置不生效**：`src/config/site/` 在构建期求值，需要重新部署；境内还要等 DCDN 缓存过期或手动刷新。
- **Umami 没有数据**：`SITE_ANALYTICS_ENABLED` 当前为 `false`（刻意关闭）；改成 `true` 并重新部署后才会加载统计脚本。
- **音乐胶囊不显示 / 没声音**：
  - 不显示：确认 `SITE_MUSIC.enabled` 为 `true`、`playlistId` 是纯数字、桌面宽度（≥640px）、歌单非空。
  - 没声音 / 自动切歌：会员曲需要 VIP 账号凭据（`NETEASE_COOKIE` 或账号密码）；Pages 版依赖每 15 分钟刷新的快照，直链约 26~28 分钟有效，过期后会自动刷新快照 / 回退公开外链；确认浏览器已更新到最新 Service Worker。
- **Pages 与主站行为差异**：Pages 没有 `/api/*` 动态路由（打赏下单不可用，仅静态化捐赠渠道开关）；留言在配置了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` 时由浏览器直连飞书机器人 Webhook，未配置则禁用；音乐读 `public/music-data/*.json` 快照；主站 / 本地走同源 API 实时解析。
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
