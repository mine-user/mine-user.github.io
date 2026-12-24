# 配置参考

本项目有三类配置，职责不重叠：

| 类型 | 位置 | 说明 |
| --- | --- | --- |
| 公开站点信息 | `src/config/site/` | 域名、文案、备案、打赏档位、PWA、曲库。会被客户端引用，**禁止写入密钥** |
| 服务端密钥 | 环境变量 → `src/config/env.ts` | 只服务端可见，通过 `envStr()` / `envSet()` 读取（先 trim 再判空） |
| 构建期注入 | GitHub Actions / Vercel 预览 | 切换「静态版 / 全栈」两种形态，一般**不写入 `.env.local`** |

模板见 [`.env.local.example`](../.env.local.example)；本地写 `.env.local`，线上密钥配在 Actions Secrets（Pages 构建期注入）或 Vercel 预览环境变量。**未配置某组凭据时，对应功能自动禁用或返回「未开通 / 未配置」，不影响其他功能。**

## 通知 Webhook

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `NOTIFY_WEBHOOK_URL` | 联系 / 打赏通知必填 | 接收 POST JSON 的地址（自建服务、n8n、Make、Zapier，或飞书 / 钉钉 / 企微群机器人） |
| `NOTIFY_WEBHOOK_FALLBACK_URL` | 否 | 主 Webhook 失败时，把失败事件（含原始 payload 与错误原因）POST 到这里 |
| `NOTIFY_WEBHOOK_SECRET` | 否 | 设置后请求携带 `Authorization: Bearer <secret>` |
| `NOTIFY_WEBHOOK_FALLBACK_SECRET` | 否 | 失败 Webhook 使用独立令牌；留空则复用 `NOTIFY_WEBHOOK_SECRET` |

## Pages 版留言直连（客户端可见）

GitHub Pages 没有服务端运行时，而对外形态就是 Pages，所以留言由**浏览器直接 POST 到飞书自定义机器人 Webhook**（`open.feishu.cn` 返回 `Access-Control-Allow-Origin: *`，允许带 `Content-Type` 的跨域预检；消息体复用服务端 `buildBotPayload`，格式与主站一致）。

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` | Pages 版留言必填 | 飞书机器人 Webhook；未配置时 Pages 版留言保持禁用（提示「仅在主站可用」）。**会内联进公开 JS，地址等同公开** |
| `NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET` | 否 | 飞书「签名校验」密钥；开启签名校验时必填，签名在浏览器内用 WebCrypto 计算。**同样会内联进公开 JS** |

> 安全提示：纯静态直连无法隐藏 Webhook 地址与签名密钥。建议在飞书机器人安全设置里开启「签名校验」+「自定义关键词」，**不要开启 IP 白名单**（访客 IP 不可控，开启后所有提交会被拒）。

## 微信支付（APIv3）

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `WECHAT_MCH_ID` | 是 | 商户号 |
| `WECHAT_APP_ID` | 是 | AppID |
| `WECHAT_API_V3_KEY` | 是 | 32 位 APIv3 密钥 |
| `WECHAT_CERT_SERIAL_NO` | 是 | 商户 API 证书序列号 |
| `WECHAT_PRIVATE_KEY` | 是 | `apiclient_key.pem` 全文；多行内容按平台的换行转义方式填入 |
| `WECHAT_PUBLIC_KEY_ID` | 是 | 微信支付公钥 ID（回调验签） |
| `WECHAT_PUBLIC_KEY` | 是 | 微信支付公钥内容 |
| `WECHAT_APP_SECRET` | 微信内支付必填 | 公众号 AppSecret，用于微信内网页授权与 JSAPI 支付 |
| `WECHAT_NOTIFY_URL` | 否 | 自定义回调地址，默认按 `SITE_URL` 拼接 |

前 7 项全部配置后才视为微信渠道已开通。

## 支付宝（RSA2）

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `ALIPAY_APP_ID` | 是 | 应用 AppID |
| `ALIPAY_PRIVATE_KEY` | 是 | 应用私钥（RSA2），多行内容按平台的换行转义方式填入 |
| `ALIPAY_PUBLIC_KEY` | 是 | 支付宝公钥，用于回调验签 |
| `ALIPAY_GATEWAY` | 否 | 默认 `https://openapi.alipay.com/gateway.do` |
| `ALIPAY_NOTIFY_URL` | 否 | 自定义回调地址，默认按 `SITE_URL` 拼接 |
| `ALIPAY_SELLER_ID` | 否 | 商户收款账号（sellerId，一般是商户邮箱）；填写后回调会校验卖家账号，挡住跨商户通知冒充 |

前三项全部配置后才视为支付宝渠道已开通。

## 订单签名与其他

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DONATION_ORDER_SECRET` | 否 | 无状态订单令牌 / openid Cookie 签名密钥（随机 32 位以上）；留空时自动从 `WECHAT_PRIVATE_KEY`（优先）或 `ALIPAY_PRIVATE_KEY` 派生 |
| `DCDN_ORIGIN_SECRET` | 否 | 火山 DCDN 回源鉴权串（`openssl rand -hex 32`）；与 DCDN 控制台回源头的 `x-dcdn-origin-auth` 一致时，才信任 `x-dcdn-client-ip` 作为访客真实 IP（限流、微信下单 IP）。不配置时境内访客 IP 会被识别为 DCDN 节点 IP |
| `NEXT_ALLOWED_DEV_ORIGINS` | 否 | 本地 / 预览环境的 dev 来源白名单（逗号分隔），供 `next.config.ts` 的 `allowedDevOrigins` 使用 |

## 本地音乐

音乐胶囊只读本地曲库，没有对应环境变量。把有授权的音频 / 封面 / 歌词按**每首歌一个子目录**放入 `music-source/<歌曲>/`（约定见该目录 `README.md`），启动或构建前会自动执行 `bun run music:import` 生成 `public/music/`（已 gitignore）。细节见 [modules.md](modules.md#音乐胶囊)。

## 构建 / 部署变量

由 GitHub Actions（对外 Pages 构建）或 Vercel（预览构建）注入：

| 变量 | 注入方 | 说明 |
| --- | --- | --- |
| `NEXT_STATIC_EXPORT` | `main.yml`（设为 `1`） | 开启静态导出：`output: 'export'` + `trailingSlash` + `basePath` |
| `NEXT_PUBLIC_SITE_DEPLOY` | `main.yml`（设为 `pages`） | 部署形态信号（客户端可见）；`pages` 时打赏改用聚合收款码、启用 Pages 版留言直连 |
| `NEXT_PUBLIC_BASE_PATH` | `main.yml`（自定义域名设为空串） | 站点子路径前缀；未设置且处于静态导出时按 `GITHUB_REPOSITORY` 仓库名推导 |
| `BUILD_ID` | `main.yml`（`github.sha`） | Next `generateBuildId` 与 SW 离线兜底页修订号 |
| `GITHUB_REPOSITORY` | Actions 内置 | 静态导出且未提供 `NEXT_PUBLIC_BASE_PATH` 时推导 basePath |
| `NODE_ENV` | 框架 / 平台内置 | 区分开发与生产行为 |

## GitHub Actions Secrets / Variables

| 工作流 | 位置 | 名称 | 用途 |
| --- | --- | --- | --- |
| `main.yml`（Pages 部署） | Environment `pages-build` | `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`、`NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET`（可选） | Pages 版留言直连飞书；**构建后内联进公开 JS，不是保密值** |
| `publish.yml`（自动发版） | 内置 `GITHUB_TOKEN` | — | 发布 `@mine-user/personal-site-nextjs` 到 GitHub Packages、创建 Release，并回写版本号提交 |

> 自动发版不需要任何仓库 secret：回写版本号用的是内置 `GITHUB_TOKEN`。前提是仓库规则集（Settings → Rules）里的 `main` 保持**已禁用** —— 内置 Actions App 无法加入规则集的 bypass 名单（UI 无此项，API 报 `Actor GitHub Actions integration must be part of the ruleset source or owner organization`），规则集一旦重新启用，回写那份提交就会被拒。历史配置的 `RELEASE_PAT` 已不再被任何工作流引用，可以删除。

## 站点配置模块（`src/config/site/`）

统一从 `@/config/site` 引入：

| 模块 | 导出 | 作用 |
| --- | --- | --- |
| `identity.ts` | `SITE_URL`、`SITE_HOSTNAME`、`SITE_DOMAIN`、`SITE_WWW_REDIRECT`、`SITE_LANG`、`SITE_LOCALE`、`SITE_NAME`、`SITE_DESCRIPTION`、`SITE_KEYWORDS`、`SITE_SIGNATURE`、`SITE_AUTHOR_NAME`、`SITE_JOB_TITLE`、`SITE_JOB_TITLE_EN`、`SITE_KNOWS_ABOUT`、`ICP_NUMBER`、`ICP_LINK`、`SITE_COPYRIGHT_START`、`SITE_USER_AGENT`、`SITE_SOCIAL_LINKS` | 域名、语言、文案、备案、社交链接、版权起始年 |
| `seo.ts` | `SITE_TWITTER_HANDLE`、`SITE_SOCIAL_IMAGE_SIZE`、`SITE_APPLE_SPLASH_SCREENS` | 分享卡尺寸与 Apple 启动图设备表 |
| `assets.ts` | `SITE_FAVICON_PATH`、`SITE_ICON_192_PATH`、`SITE_SOCIAL_IMAGE`、`SITE_APPLE_TOUCH_ICONS`、`SITE_PWA_ICONS`、`SITE_PWA_SCREENSHOTS` | 资源 URL，全部来自构建产物，只被 metadata / manifest / sitemap 引用 |
| `donation.ts` | `DONATION_MIN_AMOUNT`、`DONATION_MAX_AMOUNT`、`DONATION_SUBJECT`、`DONATION_AGGREGATE_PAY_URL` | 打赏档位、订单标题与静态版聚合收款码 |
| `cdn.ts` | `SITE_CDN_CACHE`、`SITE_DCDN_ORIGIN` | 缓存头策略（SW / API）与 DCDN 回源头约定 |
| `contact.ts` | `CONTACT_WEBHOOK_URL`、`CONTACT_WEBHOOK_SECRET`、`CONTACT_WEBHOOK_ORIGIN` | 静态版留言直连与 CSP `connect-src` 放行源站 |
| `pwa.ts` | `SITE_PWA` | SW 路径（`swUrl` / `staticExportSwUrl`）、`scope`、`offlineUrl`、旧 SW 清理清单、生命周期、CSP 跨域白名单 |
| `browser.ts` | `SITE_BROWSER_MINIMUMS`、`SITE_BROWSER_UNSUPPORTED_PATH` | 最低浏览器版本与提示页路径 `/browser-unsupported.html` |
| `music.ts` | `SITE_MUSIC`（`enabled`、`baseUrl`、`playlistFile`、`lyricsFile`）、`MusicTrack` | 本地曲库配置（当前 `baseUrl: '/music'`、`enabled: true`） |
| `export.ts` | `IS_STATIC_EXPORT`、`SITE_DEPLOY`、`IS_PAGES_DEPLOY`、`SITE_BASE_PATH`、`STATIC_API_PREFIX` | 部署形态判断（静态导出 / 主站 / 本地） |

`src/config/seo/metadata.ts` 负责 `metadata` / `viewport`、OG 与 QQ 分享 Microdata 的装配；`src/config/env.ts` 是服务端环境变量唯一入口。
