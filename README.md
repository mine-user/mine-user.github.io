<div align="center">

# 张文涛 · 个人主页

**一个能装进手机主屏的个人站点：Live2D 形象、本地曲库、境内 CDN 加速，纯静态托管，配一套自动发版的交付流程。**

[![站点](https://img.shields.io/badge/online-www.zhang--wentao.tech-2ea44f)](https://www.zhang-wentao.tech)
[![授权](https://img.shields.io/badge/license-AGPL--3.0-1f6feb)](LICENSE)
[![版本](https://img.shields.io/github/v/release/mine-user/mine-user.github.io?color=1f6feb)](https://github.com/mine-user/mine-user.github.io/releases)
[![Pages 构建](https://github.com/mine-user/mine-user.github.io/actions/workflows/main.yml/badge.svg?branch=main)](https://github.com/mine-user/mine-user.github.io/actions/workflows/main.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149eca)](https://react.dev)
[![Bun](https://img.shields.io/badge/Bun-1.4-fbf0df)](https://bun.sh)

[在线站点](https://www.zhang-wentao.tech) · [更新日志](https://github.com/mine-user/mine-user.github.io/releases) · [问题反馈](https://github.com/mine-user/mine-user.github.io/issues/new/choose) · [安全策略](SECURITY.md)

</div>

## 项目简介

这是一个长期在跑的个人站点仓库，不是模板或演示工程，每一处都对应线上真实流量：站点是 GitHub Pages 静态导出（境内访问经火山引擎 DCDN 回源加速），没有服务端运行时——没有 API 路由、中间件与响应头，需要「先算再返回」的能力全部改成构建期生成或浏览器端完成；每一次合入 `main` 都会自动算版本号、发包并生成 Release。

| 维度 | 说明 |
| --- | --- |
| 形态 | Next.js 16 App Router 纯静态导出（`output: 'export'`）+ 可安装 PWA（iOS 主屏 / 桌面 WCO） |
| 在线 | <https://www.zhang-wentao.tech>（Pages 静态版，www 与裸域均经火山 DCDN）· `mine-user.github.io`（GitHub 边缘 301 到 www；旧 Fastly 缓存可能短暂先到裸域或 HTTP） |
| 镜像 | [gitee.com/mine-user/mine-user](https://gitee.com/mine-user/mine-user)（同步可能滞后，以 GitHub 为准） |
| 交付 | GitHub Actions 负责静态部署、DCDN 刷新与自动发版；`main` 没有任何规则集 / 分支保护，走 PR 与线性历史靠约定，真正的门禁在 `publish.yml` 发包前的 `type:check` → `lint` → `build` |
| 授权 | 代码 AGPL-3.0-only，内容 CC BY-NC 4.0，`src/vendor` 保留上游许可 |

## 能力一览

| 能力 | 实现要点 |
| --- | --- |
| 首屏形象 | Live2D 看板（WebGL 能力检测 + SDK 动态加载）、视差背景、打字机签名、全局自定义光标、首屏进度圈 |
| 留言 | react-hook-form + zod 校验 + 蜜罐，浏览器直连机器人 Webhook，按主机名自适应飞书 / 钉钉 / 企微协议 |
| 打赏 | 聚合收款码：电脑端在浏览器里画二维码给手机扫，移动端按 UA 直达收银台；纯静态、到账由支付 App 提示 |
| 音乐胶囊 | 右下角悬浮播放器，只播本地曲库，支持同步 LRC；构建前自动生成清单，不请求任何第三方音乐平台 |
| PWA | Serwist 预缓存（不含 HTML）+ 离线兜底页，SW 独立 CSP，适配 iOS 主屏全屏与桌面窗口控件叠加 |
| 增长与 SEO | Metadata API、`robots` / `sitemap`、OG 与 QQ 分享卡、JSON-LD 结构化数据 |
| 兼容兜底 | 首帧脚本识别旧 UA 并跳零 JS 提示页，误判可一键放行 |
| 安全 | CSP 经 `meta` 下发（白名单单一来源 `SITE_PWA.csp`）、自动化依赖与供应链证明（SLSA provenance）、内置 vendor 副本不拉 npm |

## 技术栈

| 领域 | 选型 |
| --- | --- |
| 框架 | Next.js 16（App Router / Turbopack）· React 19 · TypeScript 7（tsc）· 6（工具链 API） |
| 样式 | Tailwind CSS v4 · tw-animate-css · normalize.css |
| 交互 | motion · parallax-js · pixi.js（Live2D 渲染）· Radix UI · lucide-react |
| 表单 | react-hook-form · @hookform/resolvers · zod |
| PWA | Serwist（`@serwist/turbopack`） |
| 运行时 | Bun 1.4.5（CI 固定版本，避免 latest 漂移） |
| 部署 | GitHub Pages 静态导出（唯一形态）· 火山引擎 DCDN 境内加速 · GitHub Actions 自动发版与 DCDN 刷新 |

## 快速开始

环境要求：Bun 1.4+（无需 Node.js）。

```bash
# 未安装 Bun 时（Windows PowerShell）：irm https://bun.sh/install.ps1 | iex
bun install
cp .env.local.example .env.local   # 不填也能启动，相关功能自动禁用
bun run dev                        # http://localhost:3000
```

| 命令 | 作用 |
| --- | --- |
| `bun run dev` | 开发服务器（启动前自动导入本地曲库） |
| `bun run build` | 生产构建（静态导出到 `out/`，产物直接可托管） |
| `bun run type:check` | `tsc --noEmit` |
| `bun run lint` / `bun run lint:fix` | ESLint，后者自动修复 |
| `bun run music:import` | 把 `music-source/` 导入为 `public/music/` 曲库 |

> `package.json` 里的脚本都写成 `bun run --bun <bin>`：不带 `--bun` 时 Bun 会尊重 `node_modules/.bin` 的 `node` shebang 回落到 Node，本机没装 Node 就直接失败。

## 配置

三类配置，边界很硬：

1. **公开站点信息** → `src/config/site/`（域名、文案、备案、PWA、曲库）。会被客户端引用，**禁止写入任何密钥**。
2. **公开的构建期变量** → `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` / `NEXT_PUBLIC_CONTACT_WEBHOOK_SECRET` 等，本地写 `.env.local`，线上配在 Actions 的 Environment `pages-build`。这类值会内联进公开 JS，等同公开。
3. **构建期注入** → `NEXT_PUBLIC_BASE_PATH`、`BUILD_ID` 由工作流注入。

站点没有服务端运行时，因此不存在服务端密钥；留言 Webhook 与签名密钥是 `NEXT_PUBLIC_*`，会内联进公开 JS。完整字段表见 **[docs/configuration.md](docs/configuration.md)**。

## 部署

| 目标 | 形态 | 关键点 |
| --- | --- | --- |
| GitHub Pages | 唯一形态：静态导出（`main.yml`） | `output: 'export'`；留言由浏览器直连 Webhook，无任何服务端能力 |
| 火山 DCDN | 当前生产边缘加速层 | `www` 与裸域均 CNAME 到 DCDN，DCDN 以 HTTPS 443 回源 GitHub Pages；DCDN 负责边缘证书。GitHub 的 DNS 检查与 Enforce HTTPS 因 CNAME 指向 DCDN 而不可用，属于当前架构下的预期状态；完整配置见下文 [DCDN 配置](#dcdn-配置边缘加速与域名归一化) |
| GitHub Packages | 自动发版（`publish.yml`） | 每次合入 `main` 递增版本、发包、建 Release |

步骤、回源鉴权、发版规则与上线验证命令：见 **[docs/deployment.md](docs/deployment.md)**。

## DCDN 配置（边缘加速与域名归一化）

当前生产链路是：访客访问 `www.zhang-wentao.tech` 或裸域 `zhang-wentao.tech`，火山引擎全站加速（DCDN）在边缘处理 HTTPS、缓存和裸域跳转，再以 HTTPS 443 回源 GitHub Pages。以下是配通这条链路的步骤；DNS 与 DCDN 控制台配置不需要改业务代码，GitHub Pages 自定义域名则在仓库设置中保存。

| 域名 | DCDN 源站 | 回源协议 / 端口 | 回源 Host | 回源 SNI | 回源重定向跟随 |
| --- | --- | --- | --- | --- | --- |
| `www.zhang-wentao.tech` | `mine-user.github.io` | HTTPS / 443 | `www.zhang-wentao.tech` | `www.zhang-wentao.tech` | 关闭 |
| `zhang-wentao.tech` | `mine-user.github.io` | HTTPS / 443 | `zhang-wentao.tech` | 关闭 | 关闭 |

两个加速域名的配置互不共享，加速区域均为全球。`www` 是正式 Canonical 域名；裸域回源时保留裸域 Host，GitHub Pages 因 Custom domain 为 `www.zhang-wentao.tech` 而返回 `301` 到 www，DCDN 不跟随该跳转，而是把跳转响应缓存并返回给访客。

### 1. 添加加速域名

控制台「全站加速 → 域名管理 → 添加域名」，分别添加 `www.zhang-wentao.tech` 与裸域 `zhang-wentao.tech`，源站都填 `mine-user.github.io`。

- `www` 的回源 Host 与 SNI 都必须是 `www.zhang-wentao.tech`。Pages 按 Host 选择站点；若写成 `mine-user.github.io` 或裸域 Host，可能得到 GitHub 的域名跳转，而不是正式站点响应。
- 裸域的回源 Host 保留 `zhang-wentao.tech`、SNI 关闭，并保持「回源重定向跟随」关闭。这样 GitHub 返回的裸域 → www `301` 会由 DCDN 透传并缓存；若把裸域 Host 也改成 www，GitHub 可能直接返回站点内容，边缘就不再产生裸域跳转。
- 两个域名的缓存、响应头、证书和跳转规则都要分别配置（控制台的域名级配置不共享、不支持继承）。

### 2. DNS 解析

当前生产配置中，`www.zhang-wentao.tech` 与 `zhang-wentao.tech` 都 CNAME 到各自的 DCDN 加速域名（形如 `*.c.vedcdnlb.com`）。若 DNS 控制台仍保留中国内地/境外分线路，境内线路必须指向 DCDN；境外是否保留 `mine-user.github.io` 默认线路，取决于是否还要让境外访客绕过 DCDN，不能再把“所有线路都必须指回 GitHub”当作当前架构的硬性前提。

需要注意：GitHub Pages 的 Custom domain 是 `www.zhang-wentao.tech`，而该域名的公共 DNS 指向 DCDN，因此 GitHub 页面可能长期显示 DNS check in progress / DNS check failed，`Enforce HTTPS` 也会因为 GitHub 无法验证域名而不可用。这不是 DCDN 边缘 HTTPS 失效：DCDN 已负责访客侧证书和 HTTPS 升级。只有在需要恢复 GitHub 自动签发/强制 HTTPS 时，才临时把 DNS 切回 GitHub 完成验证，验证后再恢复 DCDN CNAME；不要为了打开 Enforce HTTPS 而长期把生产 DNS 留在 GitHub。

### 3. 证书与旧 GitHub 域名

在 DCDN 侧分别为 `www` 和裸域申请或上传边缘证书，并开启 HTTPS。DCDN 回源使用 HTTPS 443；源站 TLS 由 GitHub/Fastly 边缘终止，www 的 SNI 必须与 Pages Custom domain 一致。

`mine-user.github.io` 是 GitHub 控制的 `github.io` 子域，不能把它的 DNS 迁入 DCDN，也不能让 DCDN 接管它的 CNAME。GitHub Pages 会按当前 Custom domain 把该域名跳转至 www，但 GitHub/Fastly 边缘可能缓存旧的裸域地址、HTTP 协议或旧查询参数；DCDN 刷新预热不会清理这层缓存。若旧域名仍返回 `http://zhang-wentao.tech` 或 `http://www...`，等待 GitHub 边缘缓存自然过期，或通过 GitHub Pages 配置变更触发重新发布/缓存失效。

首帧脚本 `src/components/head-scripts.tsx` 也会在 HTML 已到达浏览器后，把 `zhang-wentao.tech` 与 `mine-user.github.io` 的页面导航到 `https://www.zhang-wentao.tech`，并保留 path、query 和 hash。它只能兜底客户端 HTML 导航，不能拦截 GitHub/DCDN 已经返回的 HTTP 301，也不能替代边缘跳转配置。

### 4. 缓存与响应头

DCDN 里两处配置分工不同，配反了就等于没配：

- **缓存配置 → 缓存规则配置**：按路径生效，只放**一条**——「目录 `/_next/static/` → 强制缓存 365 天」。目录要写 `/_next/static/`（首尾都是 `/`）。
- **缓存配置 → 自适应缓存**：保持 **未开启**。火山是「默认策略 / 强制缓存 / 源站优先」三档，没有「不缓存」这一档；一旦开了自适应缓存，边缘会跟着 Pages 的 `max-age=600` 把 HTML 也缓存住。
- 其余路径（HTML、`sw.js`、`robots.txt`）不匹配任何规则 + 自适应缓存关闭 = **边缘不缓存，每次回源取最新**。
- **高级配置 → HTTP 响应头**：**整项保持未开启**。它全域生效、没有路径条件，开了只能一刀切，理由见下。

| 项 | 实际配置 |
| --- | --- |
| 自适应缓存 | 未开启 |
| 缓存规则 | 1 条：目录 `/_next/static/`，强制缓存，365 天（只作用于边缘 TTL） |
| HTTP 响应头 | 未开启：不设置 `Cache-Control`、不删 `ETag` |

**为什么不要再开「HTTP 响应头」**（早期做法是「设 `Cache-Control: no-cache` + 删 `ETag`」，已按实测推翻）：

1. 响应头是域名级、整站生效：控制台只有「操作类型 / 名称 / 取值类型 / 取值 / 跨域校验」五列，没有路径或后缀条件，而 DCDN 也没有按路径下发响应头的入口。
2. 缓存规则的「强制缓存」只改边缘的过期时间，**不改写给浏览器的响应头**：关掉响应头之后，`/_next/static/**` 返回的仍是 Pages 下发的 `Cache-Control: max-age=600`（拿带参数的 URL 绕开缓存键实测确认）。
3. 火山边缘**不做条件回源**：带 `If-None-Match` / `If-Modified-Since` 的请求依然回 `200` 全量，不是 `304`。所以「`no-cache` + 删 `ETag`」换不来零字节重验证，只换来全站零浏览器缓存——首页 HTML（约 57 KB）与首屏引用的 15 个 ESM chunk 加 CSS（未压缩约 0.7 MB、gzip 后约 0.21 MB）每次访问都要重下，`_next/static` 里的字体、图标与 Live2D 模型（整目录未压缩合计约 8.5 MB）也失去浏览器缓存，全压在 DCDN 边缘命中上。

关掉之后两侧的真实行为：

| 路径 | 浏览器侧 | 边缘 |
| --- | --- | --- |
| HTML、`sw.js`、`robots.txt` | `max-age=600` + `ETag`（Pages 下发，原样透传） | 不缓存，每次回源 |
| `/_next/static/**` | `max-age=600` + `ETag` | 命中（365 天） |

改动下发有分钟级延迟（裸域实测 2–3 分钟），但一旦生效就**对已缓存的边缘对象同样有效**——响应头按新配置回写，不需要刷新预热。

代价说清楚：HTML 也进了浏览器缓存（10 分钟）。发布后的这段时间里，访客手里的旧 HTML 会去要上一版已删除的 hash chunk，表现为 404 / 白屏。兜底在首帧脚本里（`src/components/head-scripts.tsx`）：脚本或 chunk 加载失败时带 `_r` 参数重新导航一次，绕开浏览器缓存拿新 HTML，`sessionStorage` 10 秒冷却防循环。真要「静态资源一年 immutable」，只能把 `/_next/static` 拆到独立加速域名再用 `assetPrefix` 指过去——当前没做。

> Pages 本身不能自定义响应头（`output: 'export'` 会丢弃 `next.config` 的 `headers()`），所以缓存控制只能在 DCDN 侧做。
>
> 两个加速域名（`www` 与裸域）都要各核一遍。
>
> 如果将来又要开响应头：输入自定义头名称时要点名称下拉 → 在「自定义响应头名称」框里**先点一下再输入** → 点下拉里的「添加」。直接回车会选成列表第一个预设头（`Content-Disposition`）。

### 5. 发版后自动刷新（可选）

HTML 在边缘不缓存、浏览器侧只有 10 分钟，发版已不依赖刷新预热来推进去。`.github/workflows/dcdn-purge.yml` 仍然保留着这条路：Pages 部署成功后由 `workflow_run` 触发，用 `tooling/purge-dcdn.ts` 调 DCDN 的 `CreatePurgePrefetchTask`，把这一版产出的 HTML 逐个刷新——`www` 与裸域是两个独立加速域名，两个都会刷。

- 配 Actions Secrets `VOLC_ACCESS_KEY` / `VOLC_SECRET_KEY`（IAM 子账号，只授「全站加速 → 刷新预热」，并把域名限定到本加速域名）才会真的刷。
- 没配就走静默跳过：工作流显示 `success`，但控制台「刷新预热 → 操作记录」里是空的。**别拿绿勾当刷新成功**。
- 手工补刷：控制台「刷新预热」提交，或本地执行（先 `--dry-run` 看清单）：

```bash
VOLC_ACCESS_KEY=… VOLC_SECRET_KEY=… bun run tooling/purge-dcdn.ts \
  --base https://www.zhang-wentao.tech,https://zhang-wentao.tech --paths-file purge-paths.txt --dry-run
```

### 6. 验证

HTML 边缘不缓存、浏览器侧只缓存 10 分钟，发版后不需要靠刷新预热来推新版本。

```bash
# HTML：期望 cache-control: max-age=600，且带 etag
curl -sI https://www.zhang-wentao.tech/ | grep -iE "cache-control|etag"
# 静态资源：chunk 文件名带内容哈希、每次构建都会变，所以先从首页 HTML 里取一个
CHUNK=$(curl -s https://www.zhang-wentao.tech/ | grep -o '/_next/static/chunks/[^"\"]*\.js' | head -1)
# 期望同样 max-age=600 + etag，且边缘命中（desc=HIT、edge;dur=0）
curl -sI "https://www.zhang-wentao.tech${CHUNK}" | grep -iE "cache-control|etag|server-timing"
# 自证响应头没被改写：带参数绕开缓存键，取到的是源站那份
curl -sI "https://www.zhang-wentao.tech${CHUNK}?cb=$(date +%s)" | grep -iE "cache-control|etag"
# 境内确实走 DCDN：关注 server、x-dsa-origin-status 与 server-timing
curl -sI https://www.zhang-wentao.tech/ | grep -iE "^server|x-dsa-origin-status|server-timing"

# 裸域 HTTP/HTTPS 都应跳到 https://www，并保留 path/query
curl -sI "https://zhang-wentao.tech/posts/example?utm_source=test" | grep -iE "^HTTP/|^location"
curl -sI "http://zhang-wentao.tech/posts/example?utm_source=test" | grep -iE "^HTTP/|^location"

# 跟随完整链路：最终应为 200，且 URL 仍在 www
curl -sS -L --max-redirs 10 -o /dev/null -w '%{http_code} %{num_redirects} %{url_effective}\n' \
  "https://mine-user.github.io/posts/example?utm_source=test"
```

当前裸域跳转由 GitHub 源站返回 `301`、DCDN 缓存并透传；因此 `Location` 是 HTTPS www，状态码可能是 `301` 而不是 `308`。旧 GitHub 域名的第一跳可能仍是 `http://www...` 或旧裸域地址，只要最终跟随到 HTTPS www 且路径/参数不丢失即可；GitHub/Fastly 缓存过期前，不要把这一现象误判成 DCDN 配置失败。

判据看火山自己的 `server-timing: cdn-cache;desc=HIT/MISS, origin;dur=…`：`HIT` 是边缘命中，`MISS` 才回源。`x-cache` / `age` 是 Pages 那层 Fastly 透传的，**不能**用来判断火山有没有缓存。

## 目录结构

```text
src/
  app/                 App Router；service-worker、offline-fallback、browser-unsupported 均为路由契约
  components/          基础 UI 与全局交互（ui、site-interaction）
  config/              site/（公开配置）· seo/（Metadata 装配）
  features/            按业务域切分：home、avatar、profile、contact、music、pwa
  lib/                 notify（Webhook 协议适配）、csp、logger、browser-support 等跨业务工具
  scripts/             首帧同步与兼容性脚本（构建为带 hash 的静态资源）
  vendor/              内置第三方副本与 Live2D 资源（各自保留上游许可）
music-source/          本地曲库导入源（每首歌一个子目录）
public/music/          生成曲库（gitignore）
tooling/               校验、曲库导入、PostCSS 插件、依赖同步脚本
docs/                  配置、部署、模块与排障文档
.github/               workflows、ISSUE_TEMPLATE、dependabot、FUNDING
```

## 质量与协作

- **门禁**：`type:check` → `lint` → `build`，发版工作流在发包前跑一遍，失败不会白烧一个版本号。
- **分支保护**：`main` 目前**没有**规则集 / 分支保护（原规则集已删除，这样内置 `GITHUB_TOKEN` 才能回写版本号）。走 PR、线性历史、签名提交全靠自觉；真正拦住坏提交的是 `publish.yml` 发包前的门禁，合入 `main` 即触发部署与发版。
- **依赖**：Dependabot 每周一 09:00（Asia/Shanghai）提 PR，次版本与补丁合并成一个 PR；`next` / `react` 的主版本留人工升级。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/configuration.md](docs/configuration.md) | 全量环境变量、Actions Secrets、`src/config/site` 模块表 |
| [docs/deployment.md](docs/deployment.md) | Pages 静态部署 / 自动发版 / DCDN 与 DNS、上线验证清单 |
| [docs/modules.md](docs/modules.md) | 留言、音乐胶囊、PWA 与安全模块的实现细节 |
| [docs/troubleshooting.md](docs/troubleshooting.md) | 常见故障、CDN 缓存与分流排查表 |

## 隐私

- 不引入第三方统计或广告脚本；访客数据不落库，留言只经机器人 Webhook 直达。
- 音乐全部来自仓库内导入的本地曲库，不请求任何三方音乐平台。

## 许可

| 对象 | 协议 |
| --- | --- |
| 站点代码 | GNU AGPL-3.0（`AGPL-3.0-only`），Copyright (c) 2026 张文涛，见 [LICENSE](LICENSE) |
| 站点内容（文字、图片、设计素材） | CC BY-NC 4.0，见 [licenses/CONTENT-LICENSE.txt](licenses/CONTENT-LICENSE.txt) |
| `src/vendor/**`、`src/features/avatar/live2d/**` | 保留各自上游许可（MIT / 0BSD / Live2D 自有条款），逐包见 [src/vendor/PROVENANCE.md](src/vendor/PROVENANCE.md) |

AGPL 的实际含义：你可以自由阅读、修改、自用，也可以自己部署；但**如果你修改后把它作为网络服务对外提供**，你必须同样以 AGPL 开放你的修改。内容与代码分开授权，转载或商用前请分别查看对应条款。

---

<sub>本站点与仓库中的第三方资源版权归各权利人所有；如发现侵权内容，请通过 [SECURITY.md](SECURITY.md) 里的邮箱联系，核实后会移除。</sub>
