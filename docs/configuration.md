# 配置参考

本项目有三类配置，职责不重叠：

| 类型 | 位置 | 说明 |
| --- | --- | --- |
| 公开站点信息 | `src/config/site/` | 域名、文案、备案、PWA、曲库。会被客户端引用，**禁止写入密钥** |
| 公开构建期变量 | 环境变量 → `src/config/site/contact.ts`、`src/config/site/base-path.ts` | `NEXT_PUBLIC_*` 会被内联进公开 JS，等同公开信息 |
| 构建期注入 | GitHub Actions | `NEXT_PUBLIC_BASE_PATH` / `BUILD_ID`，一般**不写入 `.env.local`** |

模板见 [`.env.local.example`](../.env.local.example)。站点没有服务端运行时，因此**不存在服务端密钥**：需要保密的凭据（数据库口令、私钥等）在仓库里无处安放，也不该引入。

## 留言直连 Webhook（客户端可见）

站点是纯静态托管，留言由**浏览器直接 POST 到飞书自定义机器人 Webhook**（`open.feishu.cn` 返回 `Access-Control-Allow-Origin: *`，允许带 `Content-Type` 的跨域预检；消息体由 `src/lib/notify/providers.ts` 统一构造，含访客文本消毒）。

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` | 留言功能必填 | 飞书机器人 Webhook；未配置时留言入口提示「通道尚未配置」。**会内联进公开 JS，地址等同公开** |
| `NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET` | 否 | 飞书「签名校验」密钥；开启签名校验时必填，签名在浏览器内用 WebCrypto 计算。**同样会内联进公开 JS** |

> 安全提示：纯静态直连无法隐藏 Webhook 地址与签名密钥。建议在飞书机器人安全设置里开启「签名校验」+「自定义关键词」，**不要开启 IP 白名单**（访客 IP 不可控，开启后所有提交会被拒）。表单另有蜜罐字段与 zod 校验拦截机器人。

## 打赏聚合收款码（客户端可见）

打赏是纯静态实现：电脑端把聚合收款码链接画成二维码给手机扫，移动端按 UA 一键跳转收银台。链接本身是公开信息，默认值写在 `src/config/site/donation.ts`，需要换码时用变量覆盖。

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `NEXT_PUBLIC_DONATION_PAY_URL` | 否 | 覆盖默认的拉卡拉聚合收款码链接（微信 / 支付宝都能识别的那种统一收银链接）。**构建期求值，改完要重新构建** |

## WebMCP Origin Trial（浏览器端公开 token）

WebMCP 是浏览器实验能力。Chrome、Edge 等浏览器的 Origin Trial token 只用于让已注册域名在试验期内启用对应 API，会输出到初始 HTML 中，因此**不是服务端密钥**；但不同浏览器、不同 Origin Trial 的 token 不通用，不能互相复用。

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `NEXT_PUBLIC_WEBMCP_EDGE_ORIGIN_TRIAL_TOKEN` | 否 | Edge WebMCP Origin Trial token 的可选覆盖值。默认值与 Edge token 一样写在 `src/config/site/webmcp.ts`；轮换时可更新代码默认值，也可以通过构建变量临时覆盖。 |
| `NEXT_PUBLIC_WEBMCP_CHROME_ORIGIN_TRIAL_TOKEN` | 否 | Chrome WebMCP Origin Trial token 的可选覆盖值。与 Edge 使用相同的“代码默认值 + 环境变量覆盖”方式；Chrome token 写入 `CHROME_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE`，未配置时默认为空。 |
| `NEXT_PUBLIC_WEBMCP_ORIGIN_TRIAL_TOKEN` | 否 | 通用追加 token，可用于其他 Chromium 试验或额外 token；多个 token 会去重后分别输出为 `<meta http-equiv="origin-trial">`。 |

Chrome 与 Edge 的主配置方式保持一致：token 默认写在 `src/config/site/webmcp.ts`，本地开发可写入 `.env.local`，GitHub Actions 构建时由 `main.yml` 读取同名环境变量作为可选覆盖。由于变量名以 `NEXT_PUBLIC_` 开头，它们会在构建期内联进静态 HTML/JS，不适合存放任何需要保密的凭据。

Chrome token 注册入口：<https://developer.chrome.google.cn/origintrials/#/register_trial/4163014905550602241>。Edge token 注册入口：<https://developer.microsoft.com/microsoft-edge/origin-trials/trials/0b76fe60-b266-458e-a285-04e375c0c31a>。token 到期前需要在对应控制台 Renew；修改环境变量后必须重新构建并发布，EdgeOne 缓存刷新后线上 HTML 才会更新。

### GitHub Actions 配置步骤

1. 在 Chrome/Edge Origin Trials 后台注册域名。域名按控制台要求填写裸域 `zhang-wentao.tech`，并开启子域名匹配，使 `www.zhang-wentao.tech` 也能使用；不要填写路径、查询参数或末尾斜杠。
2. 复制控制台生成的 Origin Trial token。它是公开浏览器令牌，不是 GitHub App Client ID、私钥或服务端密钥。
3. 与 Edge 一样写入 `src/config/site/webmcp.ts`：Chrome token 填入 `CHROME_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE`，Edge token 继续使用 `EDGE_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE`。
4. 如果需要在不修改代码的情况下轮换或临时覆盖，再配置同名构建变量：Chrome 使用 `NEXT_PUBLIC_WEBMCP_CHROME_ORIGIN_TRIAL_TOKEN`，Edge 使用 `NEXT_PUBLIC_WEBMCP_EDGE_ORIGIN_TRIAL_TOKEN`，其他 Chromium 试验 token 使用 `NEXT_PUBLIC_WEBMCP_ORIGIN_TRIAL_TOKEN`。`main.yml` 会从 `pages-build` 环境或仓库 Variables/Secrets 读取；这只是覆盖入口，不是 Chrome 的必需配置。
5. 合并到 `main` 触发 Pages 构建，或在 Actions 手动运行 `Deploy Next.js to GitHub Pages`。构建完成并刷新 EdgeOne 后，检查初始 HTML 是否包含对应 meta：

```bash
curl -L https://www.zhang-wentao.tech/ | grep -o '<meta http-equiv="origin-trial"[^>]*>'
```

6. 在对应浏览器中打开站点，通过 DevTools Console 检查上下文和工具：

```js
await document.modelContext?.getTools()
```

如果页面没有输出 `origin-trial` meta，优先确认变量是否在构建时存在、工作流是否重新运行、EdgeOne 是否仍缓存旧 HTML；如果 meta 存在但 API 不可用，再检查浏览器版本、Origin Trial 有效期、域名/子域名配置和浏览器 flag。

## 访问分析（Microsoft Clarity）

站点接入 Microsoft Clarity 用于会话回放、热力图和行为分析。Project ID 是浏览器端公开标识，默认值写在 `src/config/site/analytics.ts`，不是服务端密钥；Clarity 脚本由浏览器异步加载，不阻塞首屏渲染。

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `NEXT_PUBLIC_CLARITY_PROJECT_ID` | 否 | 覆盖默认 Clarity Project ID（当前为 `100qxr36k3c`）。留空且未设置代码默认值时不输出脚本。 |

CSP 白名单同样集中在 `analytics.ts`：脚本与上报域名包含 `https://www.clarity.ms`、`https://*.clarity.ms` 和 `https://c.bing.com`；图片资源继续由现有 `img-src https:` 兜底。引导脚本使用 Microsoft 官方片段的 `https://www.clarity.ms/tag/<project-id>`，不附加额外来源参数。Clarity 会收集访客行为数据，隐私政策和数据跨境合规要求需由站点所有者自行评估并在必要时补充告知/同意机制。

### 第三方 Cookie 现状

Lighthouse 的「使用第三方 Cookie」会列出 5 个，**全部来自 Clarity**，与站点自身的代码无关：本站不写任何第三方 Cookie，也没有广告或社交插件脚本。按 Microsoft 官方文档，它们的作用是：

| Cookie | 归属 | 用途 |
| --- | --- | --- |
| `_clck` / `_clsk` | 本站（第一方，Lighthouse 不列） | Clarity 用户 ID 与会话串联 |
| `CLID` | `clarity.ms`（第三方） | 标记 Clarity 第一次见到该浏览器 |
| `ANONCHK` | `clarity.ms`（第三方） | `MUID` 是否转成广告用的 `ANID`；Clarity 不用 ANID，恒为 0 |
| `MR` | `clarity.ms`（第三方） | 是否需要刷新 `MUID` |
| `MUID` | `clarity.ms`（第三方） | 微软站点通用的浏览器标识，用于广告、站点分析等 |
| `SM` | `clarity.ms`（第三方） | 在微软各域之间同步 `MUID` |

当前口径是**保留并记录**：

- 该审计是 Lighthouse 的 informative 项，不计性能分、不影响 Core Web Vitals，关掉它没有指标收益。
- 真要清掉只有两条路：① 同意门控 —— Clarity 后台 `Settings → Setup` 关闭默认 Cookie，页面侧调 `window.clarity('consentv2', { ad_Storage, analytics_Storage })` 传同意状态，未同意时 Clarity 进 cookieless 模式（每次 page view 一个临时 ID）；② 换第一方统计（自托管官方 umami + Supabase），彻底没有第三方 Cookie，但需要独立服务端运行时。
- 隐私政策已如实告知（2027-01-01 版）：`src/features/privacy/content.tsx` 的「自动收集的技术信息」写明第一方 `_clck` / `_clsk` 与微软域名上的 `CLID`、`ANONCHK`、`MR`、`MUID`、`SM`，并声明站点自身不写任何第三方 Cookie。

### DevTools「Issues」里的 Cookie 条目

Chrome DevTools 的 Issues 面板还会把同一批 Cookie 列成「Cookie」类问题，来源固定是这三条请求：

- `https://www.clarity.ms/tag/<project-id>`（引导脚本，响应头里下发 `CLID`，带 `SameSite=None; Secure`）
- `https://scripts.clarity.ms/<version>/clarity.js`（主脚本，读取上述 Cookie 后决定是否继续上报）
- `https://a.clarity.ms/collect`（上报端点）

核对结论：**本站代码里 `document.cookie` 出现 0 次**，站点自身不写任何 Cookie；这些响应里下发的是 Clarity 自己的标识，Chrome 在拦截或限制第三方 Cookie 时会把它们记进 Issues。表现是统计退化（跨页会话合并变少），页面功能、样式、交互均不受影响，也不需要加 `SameSite` 之类的站点侧修复 —— 那是 Cookie 的签发方（Microsoft）才能改的。

要让它彻底消失，只能走上面两条路之一：Clarity 同意门控，或换第一方统计。

## 本地开发

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `NEXT_ALLOWED_DEV_ORIGINS` | 否 | 本地 / 预览环境的 dev 来源白名单（逗号分隔），供 `next.config.ts` 的 `allowedDevOrigins` 使用 |

## 本地音乐

音乐胶囊读取本地曲库和 Jamendo 静态快照。把有授权的音频 / 封面 / 歌词按**每首歌一个子目录**放入 `music-source/<歌曲>/`（约定见该目录 `README.md`），启动或构建前会自动执行 `bun run music:import` 生成本地 `public/music/` 文件（已 gitignore）。Jamendo 快照源文件 `music-source/jamendo-playlist.json` 由 Jamendo Actions 生成并提交；导入脚本会复制快照到 `public/music/`，并生成统一的 `lyrics.json`。配置见 [music-source/README.md](../music-source/README.md)，细节见 [modules.md](modules.md#音乐胶囊)。

## 构建 / 部署变量

由 GitHub Actions（`main.yml`）注入：

| 变量 | 注入方 | 说明 |
| --- | --- | --- |
| `NEXT_PUBLIC_BASE_PATH` | `main.yml`（自定义域名设为空串） | 站点子路径前缀（`basePath` + 客户端 SW / 曲库路径）；未设置时按 `GITHUB_REPOSITORY` 仓库名推导 |
| `BUILD_ID` | `main.yml`（`github.sha`） | Next `generateBuildId` 与 SW 离线兜底页修订号 |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | 可选构建期变量 | Google Search Console 的 HTML 验证值；会输出 `google-site-verification` meta。验证值本身是公开标识，不是密钥 |
| `NEXT_PUBLIC_BING_SITE_VERIFICATION` | 可选构建期变量 | Bing Webmaster Tools 的 HTML 验证值；未设置时使用 `src/config/site/seo.ts` 中内置的 `5CAD41AF615E4B7199D53AE6655E84FB`，会输出 `msvalidate.01` meta |
| `NEXT_PUBLIC_WEBMCP_EDGE_ORIGIN_TRIAL_TOKEN` | 可选构建期变量 | 覆盖 `EDGE_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE`；未配置时使用代码中的公开默认值 |
| `NEXT_PUBLIC_WEBMCP_CHROME_ORIGIN_TRIAL_TOKEN` | 可选构建期变量 | 覆盖 `CHROME_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE`；未配置时使用代码中的 Chrome 默认值（当前为空） |
| `NEXT_PUBLIC_WEBMCP_ORIGIN_TRIAL_TOKEN` | 可选构建期变量 | 追加其他 WebMCP/Chromium Origin Trial token |
| `NEXT_PUBLIC_CLARITY_PROJECT_ID` | 可选构建期变量 | 覆盖 Microsoft Clarity Project ID；未配置时使用 `analytics.ts` 中的公开默认值 |
| `GITHUB_REPOSITORY` | Actions 内置 | 未提供 `NEXT_PUBLIC_BASE_PATH` 时推导 basePath |
| `NODE_ENV` | 框架内置 | 区分开发与生产行为 |

## GitHub Actions Secrets / Variables

| 工作流 | 位置 | 名称 | 用途 |
| --- | --- | --- | --- |
| `main.yml`（Pages 部署） | Environment `pages-build` / Repository Variables 或 Secrets | `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`、`NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET`（可选） | 留言直连飞书；**构建后内联进公开 JS，不是保密值** |
| `main.yml`（Pages 部署） | Environment `pages-build` / Repository Variables 或 Secrets（均为可选覆盖） | `NEXT_PUBLIC_WEBMCP_EDGE_ORIGIN_TRIAL_TOKEN`、`NEXT_PUBLIC_WEBMCP_CHROME_ORIGIN_TRIAL_TOKEN`、`NEXT_PUBLIC_WEBMCP_ORIGIN_TRIAL_TOKEN` | WebMCP 浏览器 Origin Trial 公开 token 的 CI 覆盖入口；Chrome/Edge 的主默认值均在 `src/config/site/webmcp.ts`，未配置覆盖变量时使用代码默认值 |
| `main.yml`（Pages 部署） | Environment `pages-build` / Repository Variables 或 Secrets（可选覆盖） | `NEXT_PUBLIC_CLARITY_PROJECT_ID` | Microsoft Clarity 公开 Project ID 的 CI 覆盖入口；未配置时使用 `src/config/site/analytics.ts` 默认值 |
| `edgeone-purge.yml`（EdgeOne 缓存刷新） | Repository Secrets | `TENCENT_SECRET_ID`、`TENCENT_SECRET_KEY`（兼容 `TENCENTCLOUD_SECRETID` / `TENCENTCLOUD_SECRETKEY`） | 调用 EdgeOne `CreatePurgeTask`；建议使用仅授予缓存刷新权限的子账号。未配置时脚本跳过且工作流成功，需看日志确认 |
| `edgeone-purge.yml` | Repository Variables（可选） | `EDGEONE_ZONE_ID` | 覆盖脚本默认 EdgeOne 站点 ID |
| `indexnow-ping.yml`（IndexNow 推送） | 公开文件 `public/indexnow-key.txt` | IndexNow key | 站点所有权证明；key 本身会随站点公开，不是密钥。工作流等待 `https://www.zhang-wentao.tech/indexnow-key.txt` 可访问后提交 sitemap URL；带 `[skip ci]` / `[skip release]` 的提交自动跳过 |
| `publish.yml`（自动发版） | 内置 `GITHUB_TOKEN` + `MUSIC_GITHUB_APP_*` | `MUSIC_GITHUB_APP_CLIENT_ID`、`MUSIC_GITHUB_APP_PRIVATE_KEY` | `GITHUB_TOKEN` 用于发布 GitHub Packages；GitHub App 短期令牌用于 git fetch、GraphQL 签名回写版本号和创建 Release |
| `jamendo-music-snapshot.yml` | Repository Secrets | `JAMENDO_CLIENT_ID` | Jamendo Developer Portal 申请的公开 API Client ID；仅在 Actions 服务端使用 |
| `jamendo-music-snapshot.yml` | Repository Secrets | `MUSIC_GITHUB_APP_CLIENT_ID`、`MUSIC_GITHUB_APP_PRIVATE_KEY` | Jamendo 快照与发版回写共用的 GitHub App 凭据；App 需授予仓库 Contents 读写权限、安装到本仓库，并加入 `main` 规则集 bypass 列表 |
| `jamendo-music-snapshot.yml` | Repository Variables（可选） | `JAMENDO_ENABLED`、`JAMENDO_LIMIT`、`JAMENDO_TAGS`、`JAMENDO_LANG` | 设为 `true` 后启用每日快照，默认北京时间每日 00:00（UTC 前一天 16:00）运行；数量默认 1000、最大 1000，脚本按 Jamendo 单次最多 200 条自动分页，并在本地随机排序。标签用 `+` 连接，语言过滤如 `zh`。Jamendo 主要是独立音乐，不是华语热歌榜 |

QQ 音乐快照与凭证巡检工作流已删除，因此 `QQ_MUSIC_CREDENTIAL`、`QQ_MUSIC_COOKIE`、`QQ_MUSIC_CLIENT_ID`、`QQ_MUSIC_APP_PRIVATE_KEY` 和旧数字 App ID `QQ_MUSIC_APP_ID` 均不再被当前工作流引用。确认 Jamendo 使用 `MUSIC_GITHUB_APP_*` 运行成功后，可以在 GitHub Secrets 页面清理这些旧 Secret。

> 自动发版的 npm 发布仍使用内置 `GITHUB_TOKEN`，但版本回写使用 `MUSIC_GITHUB_APP_*` 生成的短期 App 令牌调用 GitHub GraphQL `createCommitOnBranch`，GitHub 会自动签名并标记 Verified。Jamendo 音乐快照也使用同一签名提交脚本。
>
> 内置 `github-actions[bot]` 不能作为仓库规则集 bypass 身份；若 `main` 规则集仍要求 PR、部署环境、CodeQL 或代码质量检查，必须把已安装的自建 GitHub App 加入 bypass 列表。
>
> `all-branches-signed-commits` 规则集（ID `30831777`）已对 `refs/heads/*` 启用 `required_signatures`，且不设置 bypass。本地开发者必须配置 SSH/GPG 签名并把公钥加入 GitHub Signing Keys；GraphQL 生成的自动化提交本身为 Verified。历史配置的 `RELEASE_PAT` 已不再被任何工作流引用。

## 站点配置模块（`src/config/site/`）

统一从 `@/config/site` 引入：

| 模块 | 导出 | 作用 |
| --- | --- | --- |
| `identity.ts` | `SITE_URL`、`SITE_LANG`、`SITE_LOCALE`、`SITE_NAME`、`SITE_SEO_TITLE`、`SITE_DESCRIPTION`、`SITE_KEYWORDS`、`SITE_SIGNATURE`、`SITE_AUTHOR_NAME`、`SITE_AUTHOR_ALTERNATE_NAMES`、`SITE_JOB_TITLE`、`SITE_JOB_TITLE_EN`、`SITE_ORGANIZATION`、`SITE_ALUMNI`、`SITE_KNOWS_ABOUT`、`ICP_NUMBER`、`ICP_LINK`、`SITE_COPYRIGHT_START`、`SITE_SOCIAL_LINKS` | 域名、语言、品牌名、SEO 标题、描述、英文名、职位、机构/教育经历、备案、社交链接、版权起始年 |
| `analytics.ts` | `SITE_CLARITY_PROJECT_ID`、`CLARITY_CSP` | Microsoft Clarity Project ID 与 CSP 脚本/上报域名白名单 |
| `seo.ts` | `SITE_TWITTER_HANDLE`、`SITE_SOCIAL_IMAGE_SIZE`、`SITE_APPLE_SPLASH_SCREENS`、`SITE_GOOGLE_SITE_VERIFICATION`、`SITE_BING_SITE_VERIFICATION` | 分享卡尺寸、Apple 启动图设备表与搜索引擎站点验证值 |
| `assets.ts` | `SITE_FAVICON_PATH`、`SITE_ICON_192_PATH`、`SITE_SOCIAL_IMAGE`、`SITE_APPLE_TOUCH_ICONS`、`SITE_PWA_ICONS`、`SITE_PWA_SCREENSHOTS` | 资源 URL，全部来自构建产物，只被 metadata / manifest / sitemap 引用 |
| `contact.ts` | `CONTACT_WEBHOOK_URL`、`CONTACT_WEBHOOK_SECRET`、`CONTACT_WEBHOOK_ORIGIN` | 留言直连与 CSP `connect-src` 放行源站 |
| `pwa.ts` | `SITE_PWA` | SW 路径（`staticExportSwUrl`）、`scope`、`offlineUrl`、旧 SW 清理清单、生命周期（`skipWaiting` / `clientsClaim` / `navigationPreload`）、发版跟版开关 `reloadOnUpdate`、CSP 跨域白名单 |
| `browser.ts` | `SITE_BROWSER_MINIMUMS`、`SITE_BROWSER_UNSUPPORTED_PATH` | 最低浏览器版本与提示页路径 `/browser-unsupported.html` |
| `webmcp.ts` | `WEBMCP_ORIGIN_TRIAL_TOKENS`、`EDGE_WEBMCP_ORIGIN_TRIAL_TOKEN`（兼容旧导出） | 浏览器 WebMCP Origin Trial token 与构建变量覆盖；token 为公开浏览器标识 |
| `music.ts` | `SITE_MUSIC`（`enabled`、`baseUrl`、`playlistFile`、`jamendoPlaylistFile`、`lyricsFile`）、`MusicTrack` | 本地曲库与 Jamendo 静态快照配置（当前 `baseUrl: '/music'`、`enabled: true`） |
| `base-path.ts` | `SITE_BASE_PATH` | 部署前缀（`NEXT_PUBLIC_BASE_PATH`，自定义域名为空串） |

`src/config/seo/metadata.ts` 负责 `metadata` / `viewport`、OG 与 QQ 分享 Microdata 的装配。

### SEO 标题与描述

- `SITE_NAME` 是品牌主标题 `张文涛 · 个人主页`，用于 `applicationName`、manifest、OG `siteName`、JSON-LD 等位置；浏览器标签页和搜索结果标题使用以该主标题开头、并补充主题关键词的 `SITE_SEO_TITLE`，避免标题过短。
- Next.js metadata 是页面唯一的 `meta[name="description"]` 来源。QQ 分享兼容标签只输出 `itemProp="description"`，不要同时写 `name="description"`。
- `Person` JSON-LD 会输出 `alternateName`、`jobTitle`、`mainEntityOfPage`、`knowsAbout`、`sameAs`；`worksFor` 与 `alumniOf` 只有在 `SITE_ORGANIZATION` / `SITE_ALUMNI` 填写真实名称后才输出，避免结构化数据与页面内容不一致。
- 404、离线兜底等不希望被索引的页面使用完整的 `title.absolute`，并设置 `robots: { index: false, follow: false }`。
- Bing 站点验证值内置在 `src/config/site/seo.ts`，也可通过 `NEXT_PUBLIC_BING_SITE_VERIFICATION` 覆盖；Google 验证使用 `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`。
