<div align="center">

# 张文涛 · 个人主页

**一个能装进手机主屏的个人站点：Live2D 形象、本地曲库、边缘 CDN 加速，纯静态托管，配一套自动发版的交付流程。**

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

这是一个长期在跑的个人站点仓库，不是模板或演示工程，每一处都对应线上真实流量：站点是 GitHub Pages 静态导出，生产边缘已从火山引擎 DCDN 迁移到腾讯云 EdgeOne（全球可用区），没有服务端运行时——没有 API 路由、中间件与响应头，需要「先算再返回」的能力全部改成构建期生成、定时任务预生成或浏览器端完成；每一次合入 `main` 都会自动算版本号、发包并生成 Release。

| 维度 | 说明 |
| --- | --- |
| 形态 | Next.js 16 App Router 纯静态导出（`output: 'export'`）+ 可安装 PWA（iOS 主屏 / 桌面 WCO） |
| 在线 | <https://www.zhang-wentao.tech>（Pages 静态版，www 与裸域均 CNAME 到 EdgeOne）· `mine-user.github.io`（GitHub 边缘 301 到 www；旧 Fastly 缓存可能短暂先到裸域或 HTTP） |
| 镜像 | [gitee.com/mine-user/mine-user](https://gitee.com/mine-user/mine-user)（同步可能滞后，以 GitHub 为准） |
| 交付 | GitHub Actions 负责静态部署与自动发版；`main` 规则集要求 PR、部署环境、CodeQL 与代码质量检查，版本回写和音乐快照通过自建 GitHub App 短期令牌调用 GitHub GraphQL 签名提交，发包前还有 `type:check` → `lint` → `build` 门禁 |
| 授权 | 代码 AGPL-3.0-only，内容 CC BY-NC 4.0，`src/vendor` 保留上游许可 |

## 能力一览

| 能力 | 实现要点 |
| --- | --- |
| 首屏形象 | Live2D 看板（WebGL 能力检测 + SDK 动态加载）、视差背景、打字机签名、全局自定义光标、CSS 渐进入场 |
| 留言 | react-hook-form + zod 校验 + 蜜罐，浏览器直连机器人 Webhook，按主机名自适应飞书 / 钉钉 / 企微协议 |
| 打赏 | 聚合收款码：电脑端在浏览器里画二维码给手机扫，移动端按 UA 直达收银台；纯静态、到账由支付 App 提示 |
| 音乐胶囊 | 右下角悬浮播放器，支持本地曲库与 Jamendo 合法独立音乐；本地 LRC 同步，外部曲库由 Actions 生成静态快照并保留许可署名 |
| PWA | Serwist 预缓存（不含 HTML）+ 离线兜底页，SW 独立 CSP，适配 iOS 主屏全屏与桌面窗口控件叠加；发版后新 SW 接管即让页面自动跟版 |
| 隐私 | 隐私政策只有首页弹窗一种形态（无独立页面），与打赏/联系弹窗共用同一外壳 |
| 增长与 SEO | Metadata API、`robots` / `sitemap`、OG 与 QQ 分享卡、JSON-LD、`llms.txt`、IndexNow 推送 |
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
| 部署 | GitHub Pages 静态导出（唯一形态）· 腾讯云 EdgeOne 全球加速 · GitHub Actions 自动发版 |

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
| 腾讯云 EdgeOne | 当前生产边缘加速层 | `www` 与裸域均 CNAME 到 EdgeOne，以 HTTPS 443 回源 GitHub Pages；EdgeOne 负责边缘证书。GitHub DNS 检查与 Enforce HTTPS 因 CNAME 指向 EdgeOne 而不可用，属于当前架构下的预期状态 |
| GitHub Packages | 自动发版（`publish.yml`） | 每次合入 `main` 递增版本、发包、建 Release |

步骤、回源鉴权、发版规则与上线验证命令：见 **[docs/deployment.md](docs/deployment.md)**。

## EdgeOne 配置（当前生产边缘）

当前链路是：访客访问 `www.zhang-wentao.tech` 或裸域 `zhang-wentao.tech`，EdgeOne 在边缘处理 HTTPS、缓存和裸域跳转，再以 HTTPS 443 回源 GitHub Pages。

| 域名 | EdgeOne 源站 | 回源协议/端口 | 回源 Host | 边缘 CNAME |
| --- | --- | --- | --- | --- |
| `www.zhang-wentao.tech` | `mine-user.github.io` | HTTPS / 443 | `www.zhang-wentao.tech` | `www.zhang-wentao.tech.eo.dnse0.com` |
| `zhang-wentao.tech` | `mine-user.github.io` | HTTPS / 443 | `zhang-wentao.tech` | `zhang-wentao.tech.eo.dnse0.com` |

两个域名均已申请并部署 EdgeOne 免费证书。裸域回源时保留裸域 Host，GitHub Pages 因 Custom domain 为 `www.zhang-wentao.tech` 返回 `301` 到 www；当前 EdgeOne 透传该跳转，路径、query 和 hash 保留。

需要特别注意：

- EdgeOne 证书由 EdgeOne 签发和续期；GitHub 自动证书不能导出私钥安装到 EdgeOne，只用于 EdgeOne 到 GitHub 的回源 TLS。
- 公共 DNS 切换后可能有最长 10 分钟的递归缓存；本机解析尚未收敛时，应通过公共 DNS 或 `curl --resolve` 验证，不要误判为 EdgeOne 配置失败。
- EdgeOne 已为 `/_next/static/*` 配置 365 天节点缓存、强制缓存和浏览器缓存 TTL；HTML、`sw.js`、`robots.txt` 不匹配该规则。Service Worker 仍在浏览器侧缓存哈希静态资源。
- `.github/workflows/edgeone-purge.yml` 在 Pages 部署后调用 EdgeOne `CreatePurgeTask` 刷新 HTML URL；需配置腾讯云 SecretId/SecretKey。
- EdgeOne 已开启 HTTP→HTTPS 301；裸域→www 仍由 GitHub Pages 源站返回 301，两段跳转职责分开。

完整迁移记录、验证结果和 EdgeOne 刷新密钥配置见 **[docs/edgeone-migration.md](docs/edgeone-migration.md)**。

## 搜索收录与 AI 抓取

- `src/app/robots.ts` 允许通用爬虫，并显式放行 `OAI-SearchBot`、`GPTBot`、`ClaudeBot`、`PerplexityBot`、`Google-Extended` 等 AI 搜索/抓取令牌。
- `public/llms.txt` 为 AI 代理提供站点摘要、首页、GitHub、sitemap 和机器可读音乐清单；`public/llms-full.txt` 提供更完整的技术栈、功能、接口和引用边界。HTML 头部通过 `rel="describedby"` 指向 `llms.txt`。
- `src/config/seo/metadata.ts` 输出 `WebSite`、`ProfilePage`、`Person` JSON-LD，并支持 Google Search Console / Bing Webmaster 验证 meta。首页使用以 `张文涛 · 个人主页` 开头的完整 SEO 标题 `SITE_SEO_TITLE`，每个可索引页面只保留一个 `meta[name="description"]`；QQ 分享 Microdata 仅使用 `itemProp="description"`。
- `.github/workflows/indexnow-ping.yml` 在 Pages 部署成功后读取线上 sitemap，并通过 IndexNow 通知 Bing、Yandex 等参与引擎；版本号、音乐快照等带 `[skip ci]` / `[skip release]` 的提交会跳过，也可手动运行并指定 URL。
- Google 不参与 IndexNow。Google Search Console 仍需手动验证域名并提交 `https://www.zhang-wentao.tech/sitemap.xml`；Bing Webmaster Tools 可提交同一 sitemap 并查看 IndexNow 接收状态。

## 浏览器 Agent 工具（WebMCP）

站点在支持 `document.modelContext` 的 Chromium 浏览器中渐进注册 WebMCP 工具；不支持时静默跳过，不影响普通访问。当前只暴露低风险能力：

- `get_current_page`：读取当前页面 URL、标题、描述和主标题。
- `navigate_to_page`：仅允许同源 HTTP/HTTPS 路径或锚点跳转。
- `search_music`：搜索当前音乐快照，结果不包含临时音频直链。
- `control_music`：播放、暂停、切换上下首，或按 ID/关键词/下标选曲。

留言提交、打赏、删除、账号设置等有副作用或涉及用户数据的操作没有注册为 WebMCP 工具。WebMCP 仍是实验性 API，本地可通过 Chrome 的 `chrome://flags/#enable-webmcp-testing` 开启后，在 DevTools 的 WebMCP 面板验证。

完整开启步骤、自然语言示例、Console 调试方法和扩展规范见 [docs/webmcp.md](docs/webmcp.md)。

## 目录结构

```text
src/
  app/                 App Router；service-worker、offline-fallback、browser-unsupported 均为路由契约
  components/          基础 UI 与全局交互（ui、site-interaction）
  config/              site/（公开配置）· seo/（Metadata 装配）
  features/            按业务域切分：home、avatar、profile、contact、music、pwa、webmcp
  lib/                 notify（Webhook 协议适配）、csp、logger、browser-support 等跨业务工具
  scripts/             首帧同步与兼容性脚本（构建为带 hash 的静态资源）
  vendor/              内置第三方副本与 Live2D 资源（各自保留上游许可）
music-source/          本地曲库导入源（每首歌一个子目录）与 Jamendo 快照源文件
public/music/          生成曲库（整体 gitignore，构建时由导入脚本生成）
tooling/music/         本地曲库导入与 Jamendo 快照脚本
tooling/seo/           IndexNow URL 推送脚本
tooling/               校验、曲库导入、PostCSS 插件、依赖同步脚本
docs/                  配置、部署、迁移、模块与排障文档
.github/               workflows、ISSUE_TEMPLATE、dependabot、FUNDING
```

## 质量与协作

- **门禁**：`type:check` → `lint` → `build`，发版工作流在发包前跑一遍，失败不会白烧一个版本号。
- **分支保护**：`main` 已启用规则集，要求 PR、必需部署环境、CodeQL 和代码质量检查；自动版本回写与音乐快照使用 `MUSIC_GITHUB_APP_*` 短期令牌调用 `createCommitOnBranch`，由 GitHub 生成 Verified 提交。内置 `github-actions[bot]` 不能作为仓库规则集 bypass 身份，因此自动化必须使用已加入 bypass 名单的自建 GitHub App。
- **提交签名**：`all-branches-signed-commits` 规则集（ID `30831777`）已对 `refs/heads/*` 启用 `required_signatures`，且不设置 bypass。本地首次推送前需配置 SSH 或 GPG 签名，并把对应公钥加入 GitHub 的 Signing Keys：

```bash
git config --global gpg.format ssh
git config --global user.signingkey ~/.ssh/id_ed25519.pub
git config --global commit.gpgsign true
```

GitHub 网页合并、GraphQL 自动提交和已签名的 PR 合并提交均满足该规则；未签名的本地直推会被拒绝。
- **依赖**：Dependabot 每周一 09:00（Asia/Shanghai）提 PR，次版本与补丁合并成一个 PR；`next` / `react` 的主版本留人工升级。
- **社区文件**：[行为准则](CODE_OF_CONDUCT.md)、[贡献指南](CONTRIBUTING.md)、[辅助功能说明](ACCESSIBILITY.md)。无障碍问题可使用专用 Issue 模板报告。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/configuration.md](docs/configuration.md) | 全量环境变量、Actions Secrets、`src/config/site` 模块表 |
| [docs/deployment.md](docs/deployment.md) | Pages 静态部署 / 自动发版 / DNS、EdgeOne 配置与上线验证清单 |
| [docs/edgeone-migration.md](docs/edgeone-migration.md) | EdgeOne 迁移记录、当前配置、DNS 状态、验证结果与收尾待办 |
| [docs/fastly-adaptation.md](docs/fastly-adaptation.md) | 可选 Fastly 源站/TLS、缓存规则、GitHub Actions 自动刷新与鉴权说明 |
| [docs/modules.md](docs/modules.md) | 留言、音乐胶囊、PWA 与安全模块的实现细节 |
| [docs/webmcp.md](docs/webmcp.md) | WebMCP 开启方式、Agent 调用示例、Console 调试与扩展规范 |
| [docs/troubleshooting.md](docs/troubleshooting.md) | 常见故障、CDN 缓存与分流排查表 |

## 隐私

- 已接入 Microsoft Clarity 行为分析（会话回放、热力图），不引入广告脚本；访客数据由 Microsoft 按其隐私政策处理，留言内容不经统计脚本采集，留言仍只经机器人 Webhook 直达。
- 本地音乐来自仓库内导入的曲库；Jamendo Client ID 仅保存在 GitHub Actions Secret 中，浏览器只读取不含凭证的静态快照。

## 许可

| 对象 | 协议 |
| --- | --- |
| 站点代码 | GNU AGPL-3.0（`AGPL-3.0-only`），Copyright (c) 2026 张文涛，见 [LICENSE](LICENSE) |
| 站点内容（文字、图片、设计素材） | CC BY-NC 4.0，见 [licenses/CONTENT-LICENSE.txt](licenses/CONTENT-LICENSE.txt) |
| `src/vendor/**`、`src/features/avatar/live2d/**` | 保留各自上游许可（MIT / 0BSD / Live2D 自有条款），逐包见 [src/vendor/PROVENANCE.md](src/vendor/PROVENANCE.md) |

AGPL 的实际含义：你可以自由阅读、修改、自用，也可以自己部署；但**如果你修改后把它作为网络服务对外提供**，你必须同样以 AGPL 开放你的修改。内容与代码分开授权，转载或商用前请分别查看对应条款。

---

<sub>本站点与仓库中的第三方资源版权归各权利人所有；如发现侵权内容，请通过 [SECURITY.md](SECURITY.md) 里的邮箱联系，核实后会移除。</sub>
