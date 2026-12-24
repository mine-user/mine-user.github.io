<div align="center">

# 张文涛 · 个人主页

**一个能装进手机主屏的个人站点：Live2D 形象、真实支付收银台、本地曲库、境内 CDN 加速，以及一套自动发版的交付流程。**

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

这是一个长期在跑的个人站点仓库，不是模板或演示工程，每一处都对应线上真实流量与真实收款：对外服务的是 GitHub Pages 静态导出（境内访问经火山引擎 DCDN 回源加速），Vercel 只承担 PR 预览与全栈形态的构建验证，每一次合入 `main` 都会自动算版本号、发包并生成 Release。

| 维度 | 说明 |
| --- | --- |
| 形态 | Next.js 16 App Router 全栈站点 + 可安装 PWA（iOS 主屏 / 桌面 WCO） |
| 在线 | <https://www.zhang-wentao.tech>（Pages 静态版，境内走火山 DCDN）· `mine-user.github.io`（301 跳到自定义域名） |
| 镜像 | [gitee.com/mine-user/mine-user](https://gitee.com/mine-user/mine-user)（同步可能滞后，以 GitHub 为准） |
| 交付 | GitHub Actions 负责静态部署与自动发版；Vercel 只出 PR 预览；`main` 受规则集保护（走 PR、线性历史、签名提交、CodeQL） |
| 授权 | 代码 AGPL-3.0-only，内容 CC BY-NC 4.0，`src/vendor` 保留上游许可 |

## 能力一览

| 能力 | 实现要点 |
| --- | --- |
| 首屏形象 | Live2D 看板（WebGL 能力检测 + SDK 动态加载）、视差背景、打字机签名、全局自定义光标、首屏进度圈 |
| 留言 | react-hook-form + zod 校验，服务端按主机名自适应飞书 / 钉钉 / 企微机器人协议，带限流、蜜罐与失败回退通知 |
| 打赏 | 对外用聚合收款码（静态版没有服务端回调）；微信支付 APIv3 + 支付宝 RSA2 的收银台代码保留在全栈形态，只在 Vercel 预览里能跑通 |
| 音乐胶囊 | 右下角悬浮播放器，只播本地曲库，支持同步 LRC；构建前自动生成清单，不请求任何第三方音乐平台 |
| PWA | Serwist 预缓存 + 离线兜底页，SW 独立 CSP，适配 iOS 主屏全屏与桌面窗口控件叠加 |
| 增长与 SEO | Metadata API、`robots` / `sitemap`、OG 与 QQ 分享卡、JSON-LD 结构化数据 |
| 兼容兜底 | 旧 UA 307 到零 JS 提示页、裸域 308 归一化、浏览器误判可一键放行 |
| 安全 | 页面 / SW 分层 CSP（静态版经 `meta` 下发）、HSTS 与安全响应头（仅 Vercel 侧）、DCDN 回源鉴权（仅回源 Vercel 时生效）、支付回调验签 |

## 技术栈

| 领域 | 选型 |
| --- | --- |
| 框架 | Next.js 16（App Router / Turbopack）· React 19 · TypeScript 7（tsc）· 6（工具链 API） |
| 样式 | Tailwind CSS v4 · tw-animate-css · normalize.css |
| 交互 | motion · parallax-js · pixi.js（Live2D 渲染）· Radix UI · lucide-react |
| 表单 | react-hook-form · @hookform/resolvers · zod |
| 支付 | 微信支付 APIv3 · 支付宝 RSA2 · qrcode |
| PWA | Serwist（`@serwist/turbopack`） |
| 运行时 | Bun 1.4.x（`vercel.json` 的 `bunVersion` 锁定，CI 固定 1.4.5） |
| 部署 | GitHub Pages 静态导出为对外形态 · 火山引擎 DCDN 境内加速 · Vercel 只做 PR 预览（`vercel.json` 仍锁定 `bunVersion`）· GitHub Actions 自动发版 |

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
| `bun run build` / `bun run start` | 生产构建与启动 |
| `bun run type:check` | `tsc --noEmit` |
| `bun run lint` / `bun run lint:fix` | ESLint，后者自动修复 |
| `bun run music:import` | 把 `music-source/` 导入为 `public/music/` 曲库 |

> `package.json` 里的脚本都写成 `bun run --bun <bin>`：不带 `--bun` 时 Bun 会尊重 `node_modules/.bin` 的 `node` shebang 回落到 Node，本机没装 Node 就直接失败。

## 配置

三类配置，边界很硬：

1. **公开站点信息** → `src/config/site/`（域名、文案、备案、打赏档位、PWA、曲库、CDN 约定）。会被客户端引用，**禁止写入任何密钥**。
2. **服务端密钥** → 环境变量，统一走 `src/config/env.ts`；本地写 `.env.local`，线上配在 Actions Secrets（Pages 构建期注入）或 Vercel 预览环境变量。未配置的渠道自动降级为禁用，不影响其他功能。
3. **构建期注入** → `NEXT_STATIC_EXPORT`、`NEXT_PUBLIC_SITE_DEPLOY`、`BUILD_ID` 等由工作流注入，用于切换「主站 / 静态版」两种形态。

完整字段表（通知 Webhook、Pages 直连、微信 / 支付宝、订单签名、DCDN）：见 **[docs/configuration.md](docs/configuration.md)**。

## 部署

| 目标 | 形态 | 关键点 |
| --- | --- | --- |
| GitHub Pages | 对外形态：静态导出（`main.yml`） | 删掉 `src/app/api` 后 `output: 'export'`；打赏用聚合收款码，留言由浏览器直连 Webhook |
| 火山 DCDN | 境内加速层 | DNS 分线路：境内 CNAME 到 DCDN，**默认线路指向 Pages**（自定义域名证书由 GitHub 托管）；完整配置见下文 [DCDN 配置](#dcdn-配置境内加速) |
| Vercel | 只做 PR 预览 | `bunVersion: 1.4.x`；不要写 `engines.node`（会覆盖 Bun 运行时）；不再是生产源站 |
| GitHub Packages | 自动发版（`publish.yml`） | 每次合入 `main` 递增版本、发包、建 Release |

步骤、回源鉴权、发版规则与上线验证命令：见 **[docs/deployment.md](docs/deployment.md)**。

## DCDN 配置（境内加速）

境内访客走火山引擎全站加速（DCDN）回源 GitHub Pages，境外直连 Pages。以下是配通这条链路的完整步骤，全部在 DNS 与 DCDN 控制台完成，不需要改代码。

| 项 | 值 |
| --- | --- |
| 加速域名 | DCDN 分配的加速域名，形如 `www.zhang-wentao.tech.c.vedcdnlb.com` |
| 源站 | 域名 `mine-user.github.io` |
| 回源协议 / 端口 | HTTPS / 443 |
| 回源 Host 与 SNI | `www.zhang-wentao.tech` |

### 1. 添加加速域名

控制台「全站加速 → 域名管理 → 添加域名」，加速域名填 `www.zhang-wentao.tech`，源站按上表配置。回源 Host 与 SNI 必须是站点域名 —— Pages 按 Host 选站点，写成 `mine-user.github.io` 会 301 到仓库域名。

### 2. DNS 分线路解析

同一个主机名按线路解析，这是「境内加速、境外直连」的全部实现：

| 线路 | 类型 | 值 |
| --- | --- | --- |
| 中国内地 | CNAME | DCDN 加速域名 |
| 默认 / 境外 | CNAME | `mine-user.github.io` |

**默认线路必须指回 Pages**：站点自定义域名的证书由 GitHub 签发，境内线路指回 DCDN 会形成验证回环，证书续期直接失败。

### 3. 证书

在 DCDN 侧为该域名上传或申请证书（免费证书即可），并开启 HTTPS。回源已是 HTTPS，源站证书由 GitHub 托管，无需额外配置。

### 4. 缓存规则

按优先级四条，前两条是这套架构的关键：

| 顺序 | 匹配 | 缓存策略 |
| --- | --- | --- |
| 1 | `/service-worker/sw.js`、`/sw.js` | **不缓存**，否则 Service Worker 更新推不下去 |
| 2 | 全部 HTML（`/`、`/*/`、`/*.html`） | **不缓存**（做不到就 TTL ≤ 60 秒） |
| 3 | `/_next/static/*` | 忽略源站 TTL，`max-age=31536000` + `immutable` |
| 4 | `robots.txt`、`sitemap.xml`、`manifest.webmanifest` | 短 TTL，≤ 1 小时 |

HTML 不缓存的原因：Pages 每次部署替换整站，旧 HTML 里的 `_next/static` 哈希在新版里已经不存在，HTML 一旦被缓存住，重访就会出现「发版后 404 + 资源 preload 了却没用到」。

> Pages 本身不能自定义响应头（`output: 'export'` 会丢弃 `next.config` 的 `headers()`），所以缓存控制只能在 DCDN 侧做。

### 5. 发版后自动刷新

`.github/workflows/dcdn-purge.yml` 在 Pages 部署 run 成功后由 `workflow_run` 触发，用 `tooling/purge-dcdn.ts` 调 DCDN 的 `CreatePurgePrefetchTask`，把这一版产出的 HTML（取自该次部署的 Pages 产物）逐个刷新。只刷 HTML：`_next/static/**` 带内容哈希，新版是全新 URL。

- 配 Actions Secrets：`VOLC_ACCESS_KEY` / `VOLC_SECRET_KEY`（IAM 子账号，只授「全站加速 → 刷新预热」，并把域名限定到本加速域名）。**不配则自动跳过**，部署照常成功。
- 手工补刷：控制台「刷新预热」提交，或本地执行（先 `--dry-run` 看清单）：

```bash
VOLC_ACCESS_KEY=… VOLC_SECRET_KEY=… bun run tooling/purge-dcdn.ts \
  --base https://www.zhang-wentao.tech --paths-file purge-paths.txt --dry-run
```

### 6. 验证

```bash
# HTML 不缓存：期望 no-cache / max-age=0（或 60 秒以内的短 TTL）
curl -sI https://www.zhang-wentao.tech/ | grep -i cache-control
# 静态资源长缓存：期望 max-age=31536000
curl -sI https://www.zhang-wentao.tech/_next/static/chunks/turbopack-2lihmh2pdnr2x.js | grep -i cache-control
# Service Worker 不缓存
curl -sI https://www.zhang-wentao.tech/service-worker/sw.js | grep -i cache-control
# 境内确实命中 DCDN：期望出现 volc-dcdn
curl -sI https://www.zhang-wentao.tech/ | grep -iE "^(server|x-cache)"
```

## 目录结构

```text
src/
  app/                 App Router；api、service-worker、offline-fallback、browser-unsupported 均为路由契约
  components/          基础 UI 与全局交互（ui、site-interaction）
  config/              env.ts（服务端密钥唯一入口）· site/（公开配置）· seo/（Metadata 装配）
  features/            按业务域切分：home、avatar、profile、contact、donate、music、pwa
  lib/                 http、logger、csp、browser-support 等跨业务工具
  server/              Webhook 协议适配与去重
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
- **分支保护**：`main` 受规则集约束（走 PR、线性历史、签名提交、CodeQL、部署检查），合入即触发部署与发版。
- **依赖**：Dependabot 每周一 09:00（Asia/Shanghai）提 PR，次版本与补丁合并成一个 PR；`next` / `react` 的主版本留人工升级。
- **提交与 PR**：PR 模板要求填写影响面（部署配置 / 对外接口 / PWA 视口 / 依赖）与回滚方式；issue 走表单，安全问题走私密渠道。
- **安全**：漏洞报告流程与响应时限见 [SECURITY.md](SECURITY.md)，不要开公开 issue。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/configuration.md](docs/configuration.md) | 全量环境变量、Actions Secrets、`src/config/site` 模块表 |
| [docs/deployment.md](docs/deployment.md) | Pages 对外形态 / Vercel 预览 / 自动发版 / DCDN 与 DNS、上线验证清单 |
| [docs/modules.md](docs/modules.md) | 留言、打赏、音乐胶囊、PWA 与安全模块的实现细节 |
| [docs/troubleshooting.md](docs/troubleshooting.md) | 常见故障、Pages 与预览差异、CDN 分流排查表 |

## 隐私

- 不引入第三方统计或广告脚本；访客数据不落库，留言只经机器人 Webhook 直达。
- 音乐全部来自仓库内导入的本地曲库，不请求任何三方音乐平台。
- 打赏只保留完成交易所必需的订单状态，不存储支付凭证。

## 许可

| 对象 | 协议 |
| --- | --- |
| 站点代码 | GNU AGPL-3.0（`AGPL-3.0-only`），Copyright (c) 2026 张文涛，见 [LICENSE](LICENSE) |
| 站点内容（文字、图片、设计素材） | CC BY-NC 4.0，见 [licenses/CONTENT-LICENSE.txt](licenses/CONTENT-LICENSE.txt) |
| `src/vendor/**`、`src/features/avatar/live2d/**` | 保留各自上游许可（MIT / 0BSD / Live2D 自有条款），逐包见 [src/vendor/PROVENANCE.md](src/vendor/PROVENANCE.md) |

AGPL 的实际含义：你可以自由阅读、修改、自用，也可以自己部署；但**如果你修改后把它作为网络服务对外提供**，你必须同样以 AGPL 开放你的修改。内容与代码分开授权，转载或商用前请分别查看对应条款。

---

<sub>本站点与仓库中的第三方资源版权归各权利人所有；如发现侵权内容，请通过 [SECURITY.md](SECURITY.md) 里的邮箱联系，核实后会移除。</sub>
