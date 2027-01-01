# 部署与发布

> **2026-12-27 迁移状态**：生产 DNS 已切到腾讯云 EdgeOne，两个域名的 EdgeOne 免费证书、HTTP→HTTPS 301、`/_next/static/*` 长缓存和 EdgeOne 刷新工作流均已就绪。仓库内旧 DCDN 刷新代码与回滚步骤已移除；火山控制台资源的停用或删除需另行确认。完整迁移记录和验证结果见 [edgeone-migration.md](./edgeone-migration.md)。

## 架构总览

```text
源码 push → main
 ├─ main.yml       → bun install → bun run build（output: 'export'）→ 供应链证明 → GitHub Pages
 ├─ publish.yml    → 版本号 +1 → 发 GitHub Packages → 回写版本号 → 建 Release
 ├─ edgeone-purge.yml → 部署完成后刷新腾讯云 EdgeOne 缓存
 └─ indexnow-ping.yml → SEO/首屏相关变更部署成功后推送 IndexNow URL

访客
 ├─ `www.zhang-wentao.tech` / `zhang-wentao.tech` → 腾讯云 EdgeOne（HTTPS 边缘 + 回源 GitHub Pages）
 └─ 若 DNS 仍保留境外默认线路 → 可直接访问 GitHub Pages（当前归一化以 EdgeOne 配置为准）
```

`www` 是正式 Canonical 域名；裸域在 EdgeOne 回源 GitHub 时由 GitHub 返回 `301` 到 www，EdgeOne 当前透传并缓存该跳转。旧 `mine-user.github.io` 域名受 GitHub DNS 与 Fastly 缓存约束，不能迁入 EdgeOne。

站点只有**一种**部署形态：GitHub Pages 静态托管。`next.config.ts` 固定 `output: 'export'`，
产物是一批 HTML + 静态资源，没有服务端运行时 —— 没有 API 路由、没有中间件、没有响应头，
所有需要「先算再返回」的能力都改成构建期生成或浏览器端完成（见 `docs/modules.md`）。

## GitHub Pages（唯一对外形态）

- **域名**：在仓库 Settings → Pages 的「Custom domain」里填 `www.zhang-wentao.tech`。
  Actions 形态的 Pages 把域名记在仓库设置里，**仓库内没有 `CNAME` 文件**（那是旧的分支部署形态才会自动生成的文件），
  换域名要改设置，不是改文件。正式地址是域名根路径，CI 注入 `NEXT_PUBLIC_BASE_PATH=''`；
  子路径部署时才需要非空前缀。
- **DNS 检查与 HTTPS**：生产 CNAME 指向 EdgeOne 时，GitHub 页面可能长期显示 DNS 检查中/失败，
  且 `Enforce HTTPS` 不可用。这是因为 GitHub 无法把该 CNAME 验证为自己的 Pages 地址；
  访客侧证书与 HTTPS 由 EdgeOne 免费证书负责，不影响 `https://www.zhang-wentao.tech` 正常访问。
  只有需要恢复 GitHub 自动签证书或强制 HTTPS 时，才临时把 DNS 切回 GitHub、完成验证后再恢复 EdgeOne CNAME。
- **前置条件（一次性）**：仓库 Settings → Pages → Source 必须选「GitHub Actions」。
- **构建**：`bun install --frozen-lockfile` → `bun run build`（`bun run --bun next build`，
  静态导出由 `next.config.ts` 决定），Bun 固定 1.4.5，`BUILD_ID` 取提交 SHA。
- **构建后的两件事**（`main.yml`）：
  1. 把 `out/service-worker/sw.js` 与 `.map` 复制到 `out/` 根：静态托管会剥离
     `Service-Worker-Allowed` 响应头，SW 必须位于作用域根目录才能拿到 `/` 作用域；
  2. `touch out/.nojekyll`：跳过 Jekyll 处理，保留下划线开头的 `_next` 资源。
- **供应链证明**：构建结束后对整站 tar.gz 签发 SLSA provenance 并上传为工作流产物，
  可用 `gh attestation verify pages-site.tar.gz --repo <owner>/<repo>` 校验字节来源。
- **缓存**：Pages 对部分静态资源下发较短的 `Cache-Control`，但带哈希的 JS/CSS 通常也会有一年缓存策略。
  带哈希的 `/_next/static/*` 同时由 Service Worker 的 `CacheFirst`、EdgeOne 节点缓存 TTL 和浏览器缓存 TTL 补长；
  HTML、`sw.js`、`robots.txt` 不进入这条长缓存规则。

## 域名、DNS 与 EdgeOne

- 正式 Canonical 域名是 `https://www.zhang-wentao.tech`。当前裸域 `zhang-wentao.tech`
  的 HTTPS 请求由 GitHub 源站返回 `301` 到 www，EdgeOne 透传该响应并保留 path、query 与 hash；
  状态码是 `301`，不是 `308`。
- EdgeOne 站点 ID 为 `zone-3z31tumpb505`，接入方式为 CNAME，加速区域为全球可用区；
  两个加速域名的源站均为 `mine-user.github.io`、HTTPS 443：
  - `www`：回源 Host 为 `www.zhang-wentao.tech`，CNAME 为 `www.zhang-wentao.tech.eo.dnse0.com`。
  - 裸域：回源 Host 为 `zhang-wentao.tech`，CNAME 为 `zhang-wentao.tech.eo.dnse0.com`。
- EdgeOne 添加 HTTPS 源站时没有单独的 SNI 输入项；当前按回源 Host 建立 TLS。
  若后续需要严格审计 SNI、回源重定向跟随或回源 Host，应在 EdgeOne「源站配置」和回源日志中复核。
- `mine-user.github.io` 的 DNS 由 GitHub 控制，不能迁入 EdgeOne。它由 GitHub Pages 按
  Custom domain 跳转；GitHub/Fastly 缓存可能在域名切换后仍保留旧裸域或 HTTP `Location`。
  EdgeOne 刷新不清理这层缓存，需等待 GitHub 边缘过期或通过 GitHub 侧变更促使失效。
- 首帧内联脚本 `src/components/head-scripts.tsx` 只在 HTML 到达浏览器后兜底归一化
  `zhang-wentao.tech` 与 `mine-user.github.io`，不能替代边缘 301，也不能拦截 EdgeOne/GitHub
  已缓存的重定向响应。浏览器版本过低检查同样由首帧脚本完成
  （跳转目标见 `SITE_BROWSER_UNSUPPORTED_PATH`）。
- 缓存规则已在 EdgeOne 规则引擎发布：URL Path 匹配 `/_next/static/*`，节点缓存 TTL 与浏览器缓存 TTL 均为 365 天，
  节点侧开启强制缓存。HTML、`sw.js`、`robots.txt` 不匹配该规则，避免长期停在旧版本
  （旧 HTML 引用的旧哈希资源在 Pages 上已不存在）。
- EdgeOne 强制 HTTPS 已在站点级配置为 301；裸域到 www 仍由 GitHub Pages 源站返回 301，EdgeOne 透传。
- 发布后的 EdgeOne 刷新由 `.github/workflows/edgeone-purge.yml` 执行，脚本为 `tooling/purge-edgeone.ts`。
  工作流刷新当前 HTML，并对比上一版 Pages 产物，精准刷新发生变化的 `music/**` 文件（如 `jamendo-playlist.json`、`lyrics.json`、`.lrc`）以及 `llms.txt`、`llms-full.txt`、`robots.txt`、`sitemap.xml`、`indexnow-key.txt`；上一版产物不可用时回退刷新当前音乐 JSON/LRC 和上述 SEO/AI 文件。
  需配置 `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY`；未配置时工作流跳过刷新。

## 搜索收录与 AI 抓取

- `robots.txt` 由 `src/app/robots.ts` 静态生成，除通配爬虫外显式允许常见 AI 搜索/抓取令牌；`sitemap.xml` 由 `src/app/sitemap.ts` 生成。
- `public/llms.txt` 提供 AI 代理可读的站点摘要和入口，`public/llms-full.txt` 提供完整技术栈、功能、数据接口与引用边界；首页 HTML 通过 `rel="describedby"` 关联 `llms.txt`。
- IndexNow 密钥文件为 `public/indexnow-key.txt`，部署后可通过 `https://www.zhang-wentao.tech/indexnow-key.txt` 访问。`indexnow-ping.yml` 在 Pages 部署成功后推送；带 `[skip ci]` / `[skip release]` 的版本或数据快照提交会跳过，手动运行可传入指定 URL。
- 如需暂停自动推送，可停用 `indexnow-ping.yml` 工作流；手动运行仍可按需执行。
- Google 不支持 IndexNow。Google Search Console 需手动验证域名并提交 `sitemap.xml`；Bing Webmaster Tools 可提交同一 sitemap，并在 IndexNow 报告中查看接收状态。
- Bing 的 HTML 验证标签已内置在 `src/config/site/seo.ts`，部署后会输出 `<meta name="msvalidate.01" content="5CAD41AF615E4B7199D53AE6655E84FB" />`；如需覆盖，可配置 `NEXT_PUBLIC_BING_SITE_VERIFICATION`。Google 验证值仍可通过 `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` 配置，重新部署后生效。
- 每个可索引页面只能有一个 `meta[name="description"]`。QQ 分享需要的 Microdata 描述使用 `itemProp="description"`，不要再写 `name="description"`；首页 SEO 标题使用 `SITE_SEO_TITLE`，404/离线等不收录页面使用完整的 absolute 标题并保持 `noindex`。
- Microsoft Clarity 引导脚本由 `src/components/analytics/clarity-analytics.tsx` 输出，CSP 已放行 `https://www.clarity.ms`、`https://*.clarity.ms` 与 `https://c.bing.com`。部署后在浏览器 Network 中确认 `clarity.ms/tag/...` 返回 200，且 Console 无 CSP 拦截；Clarity 后台通常需要等待一段时间才显示数据。

## 浏览器 Agent 工具（WebMCP）

- `src/features/webmcp/webmcp-page-tools.tsx` 通过 `getWebMcpContext()` 兼容 `document.modelContext` 与旧版 `navigator.modelContext`；不支持 WebMCP 的浏览器不会报错，也不会加载额外服务端接口。
- 当前开放页面读取、同源导航、音乐搜索和音乐播放控制；工具结果不包含第三方音乐平台临时音频直链或凭证。
- 留言提交、打赏、删除、账号设置等副作用操作未注册。后续新增工具时必须校验参数、限制同源/路径范围，并在描述中明确是否有副作用。
- Chrome/Edge 生产环境分别使用独立 Origin Trial token，根布局会输出 `WEBMCP_ORIGIN_TRIAL_TOKENS`；本地验证可开启 Chrome 的 `chrome://flags/#enable-webmcp-testing` 或 Edge 的 WebMCP for testing 旗标。WebMCP 仍处于实验阶段，浏览器 API 可能变化。
- 完整使用说明、Agent 自然语言示例、Console 手动调用和排障方法见 [webmcp.md](./webmcp.md)。

## 自动发版

`publish.yml` 在每次推送到 `main` 时递增版本号（patch 满 50 进位 minor、minor 满 50 进位 major）、
发 GitHub Packages、回写 `package.json` 版本号、建 Release + tag。发版提交带 `[skip ci]`，
不会重复触发 Pages 部署。回写使用 `MUSIC_GITHUB_APP_CLIENT_ID` /
`MUSIC_GITHUB_APP_PRIVATE_KEY` 生成的短期 GitHub App 令牌调用 GitHub GraphQL
`createCommitOnBranch`，提交由 GitHub 自动签名；因此即使规则集要求 Verified 提交，
也不需要 PAT 或 GPG 私钥。内置 `GITHUB_TOKEN` 不能加入仓库规则集 bypass 名单，
所以该自建 App 必须同时具备 Contents 读写权限并位于规则集 bypass 列表。脚本位于
`tooling/github/create-signed-commit.sh`，并发重试时以最新远端 HEAD 作为
`expectedHeadOid`。Release Notes 步骤会先 fetch 最新 `main` 引用，避免 GraphQL 提交只存在于远端、
本地执行 `git log <version-sha>^` 时找不到父提交。

### 发版后客户端怎么跟版

发版会让上一版的哈希资源消失（Pages 只保留最新一次部署），所以三类兜底都在：

1. HTML 由 EdgeOne 改写为 `cache-control: max-age=0, must-revalidate`（规则「HTML 文档浏览器每次校验」，`edgeone-security.yml --mode revalidate`，条件按 `/`、`/index.html`、`/404.html` 等 5 个文档入口字面枚举），浏览器每次导航回边缘校验，发版后不会再拿旧文档配新哈希资源；节点侧仍是 30 分钟缓存（该规则 `IgnoreCacheControl=on`），并在部署后刷新，所以不是每次回源；
2. 首帧内联脚本在脚本 / chunk 加载失败时带 `_r` 重新导航一次（`sessionStorage` 10 秒冷却，见 [modules.md](./modules.md)）；
3. Service Worker 常开 `skipWaiting` + `clientsClaim`，新版本激活即接管，页面侧接住 `controllerchange` 自动刷新一次（60 秒冷却、用户输入中最多让路 45 秒），并在 `activate` 时清掉上一版遗留的 `serwist-precache-*` 缓存包。

HTML 现在由边缘下发 `max-age=0, must-revalidate`，「旧文档 + 新资源」的时间窗已经关掉；如果仍有标签页报「旧哈希 404 / `…css was preloaded but not used`」，说明它是在该规则下发前就已缓存的文档，`Ctrl+F5` 一次即可。排查口径见 [troubleshooting.md](./troubleshooting.md)。

## 上线验证清单

1. `bun run type:check`、`bun run lint`、`bun run build` 全部通过；
2. `out/index.html` 内含 `<meta http-equiv="Content-Security-Policy">`，控制台无 CSP 违规；
3. 首页 Live2D 形象能起（WebGL 可用时），`canvas` 尺寸非 0；
4. `/sw.js` 可访问且 scope 为 `/`，DevTools → Application → Service Workers 显示 activated；
5. 留言弹窗能提交（配置了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` 时）并收到机器人消息；
6. 随机打一个不存在的路径，返回 404 页而不是空白；
7. `curl -sIL https://zhang-wentao.tech/<path>?query=1` 最终为 `200`，URL 收敛到
   `https://www.zhang-wentao.tech/<path>?query=1`；`mine-user.github.io` 允许经过 GitHub 旧缓存
   跳转，但最终链路不能出现同址循环。
8. `/robots.txt`、`/sitemap.xml`、`/llms.txt`、`/llms-full.txt` 和 `/indexnow-key.txt` 均返回 `200`，且 robots 中包含 AI 爬虫允许规则。
9. 手动运行一次 `IndexNow URL push`，确认脚本输出 HTTP `200` 或 `202`；`202` 表示密钥仍在异步验证，稍后重试即可。
10. 在支持 WebMCP 的 Chromium 浏览器中确认 `get_current_page`、`search_music` 可返回结果，`control_music` 能播放/切歌；不支持的浏览器无控制台报错。

EdgeOne 迁移专项验证还应包含：

```bash
# 公共 DNS CNAME 已收敛到 eo.dnse0.com
curl -sS 'https://1.1.1.1/dns-query?name=www.zhang-wentao.tech&type=CNAME' \
  -H 'accept: application/dns-json'

# 真实证书校验、EdgeOne 响应头与源站状态
curl -sS -D - -o /dev/null https://www.zhang-wentao.tech/ | \
  grep -iE '^HTTP/|server:|EO-Cache|cache-control|etag'

# 裸域 301 保留 path/query
curl -sS -D - -o /dev/null \
  'https://zhang-wentao.tech/posts/example?utm_source=test' | \
  grep -iE '^HTTP/|^location:|EO-Cache'
```

若本机递归 DNS 仍是旧 CNAME，可从公共 DNS 取 EdgeOne 目标 A 记录后用 `curl --resolve` 强制指定节点；
不同边缘节点的证书部署和回源连通可能有分钟级差异。
