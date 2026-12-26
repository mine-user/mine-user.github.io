# 部署与发布

## 架构总览

```text
源码 push → main
 ├─ main.yml       → bun install → bun run build（output: 'export'）→ 供应链证明 → GitHub Pages
 ├─ publish.yml    → 版本号 +1 → 发 GitHub Packages → 回写版本号 → 建 Release
 └─ dcdn-purge.yml → 部署完成后刷新火山引擎 DCDN 缓存

访客
 ├─ `www.zhang-wentao.tech` / `zhang-wentao.tech` → 火山引擎 DCDN（HTTPS 边缘 + 回源 GitHub Pages）
 └─ 若 DNS 仍保留境外默认线路 → 可直接访问 GitHub Pages（当前归一化以 DCDN 配置为准）
```

`www` 是正式 Canonical 域名；裸域在 DCDN 回源 GitHub 时由 GitHub 返回 `301` 到 www，DCDN 缓存并透传该跳转。旧 `mine-user.github.io` 域名受 GitHub DNS 与 Fastly 缓存约束，不能迁入 DCDN。

站点只有**一种**部署形态：GitHub Pages 静态托管。`next.config.ts` 固定 `output: 'export'`，
产物是一批 HTML + 静态资源，没有服务端运行时 —— 没有 API 路由、没有中间件、没有响应头，
所有需要「先算再返回」的能力都改成构建期生成或浏览器端完成（见 `docs/modules.md`）。

## GitHub Pages（唯一对外形态）

- **域名**：在仓库 Settings → Pages 的「Custom domain」里填 `www.zhang-wentao.tech`。
  Actions 形态的 Pages 把域名记在仓库设置里，**仓库内没有 `CNAME` 文件**（那是旧的分支部署形态才会自动生成的文件），
  换域名要改设置，不是改文件。正式地址是域名根路径，CI 注入 `NEXT_PUBLIC_BASE_PATH=''`；
  子路径部署时才需要非空前缀。
- **DNS 检查与 HTTPS**：生产 CNAME 指向 DCDN 时，GitHub 页面可能长期显示 DNS 检查中/失败，
  且 `Enforce HTTPS` 不可用。这是因为 GitHub 无法把该 CNAME 验证为自己的 Pages 地址；
  访客侧证书与 HTTPS 升级由 DCDN 负责，不影响 `https://www.zhang-wentao.tech` 正常访问。
  只有需要恢复 GitHub 自动签证书或强制 HTTPS 时，才临时把 DNS 切回 GitHub、完成验证后再恢复 DCDN。
- **前置条件（一次性）**：仓库 Settings → Pages → Source 必须选「GitHub Actions」。
- **构建**：`bun install --frozen-lockfile` → `bun run build`（`bun run --bun next build`，
  静态导出由 `next.config.ts` 决定），Bun 固定 1.4.5，`BUILD_ID` 取提交 SHA。
- **构建后的两件事**（`main.yml`）：
  1. 把 `out/service-worker/sw.js` 与 `.map` 复制到 `out/` 根：静态托管会剥离
     `Service-Worker-Allowed` 响应头，SW 必须位于作用域根目录才能拿到 `/` 作用域；
  2. `touch out/.nojekyll`：跳过 Jekyll 处理，保留下划线开头的 `_next` 资源。
- **供应链证明**：构建结束后对整站 tar.gz 签发 SLSA provenance 并上传为工作流产物，
  可用 `gh attestation verify pages-site.tar.gz --repo <owner>/<repo>` 校验字节来源。
- **缓存**：Pages 对静态资源统一发 `Cache-Control: max-age=600`，无法自定义。
  带哈希的 `/_next/static/*` 由 Service Worker 的 `CacheFirst` 在浏览器侧补长缓存，
  边缘侧靠 DCDN 的自定义 TTL；这两条都在 `src/app/sw.ts` 与 DCDN 控制台里，不在这份仓库。

## 域名、DNS 与 DCDN

- 正式 Canonical 域名是 `https://www.zhang-wentao.tech`。当前裸域 `zhang-wentao.tech`
  的 HTTP/HTTPS 请求都应在边缘收敛到 www，并保留 path、query 与 hash；实测 GitHub 源站返回
  `301`，DCDN 缓存并透传，状态码不是 `308`。
- `www` 与裸域是两个独立 DCDN 加速域名，源站均为 `mine-user.github.io`、HTTPS 443：
  - `www`：回源 Host 与 SNI 均为 `www.zhang-wentao.tech`。
  - 裸域：回源 Host 保留 `zhang-wentao.tech`，SNI 关闭，回源重定向跟随关闭；
    这样 GitHub 的裸域 → www 跳转不会被 DCDN 跟随成内部 200，而是作为 301 返回客户端。
- `mine-user.github.io` 的 DNS 由 GitHub 控制，不能迁入 DCDN。它由 GitHub Pages 按
  Custom domain 跳转；GitHub/Fastly 缓存可能在域名切换后仍保留旧裸域或 HTTP `Location`。
  DCDN 刷新不清理这层缓存，需等待 GitHub 边缘过期或通过 GitHub 侧变更促使失效。
- 首帧内联脚本 `src/components/head-scripts.tsx` 只在 HTML 到达浏览器后兜底归一化
  `zhang-wentao.tech` 与 `mine-user.github.io`，不能替代边缘 301，也不能拦截 DCDN/GitHub
  已缓存的重定向响应。浏览器版本过低检查同样由首帧脚本完成
  （跳转目标见 `SITE_BROWSER_UNSUPPORTED_PATH`）。
- 缓存规则只对 `/_next/static/*` 配长 TTL；HTML 保持 Pages 下发的短 TTL，
  否则会长期停在旧版本（旧 HTML 引用的旧哈希资源在 Pages 上已不存在）。
- 刷新 DCDN 缓存走 `.github/workflows/dcdn-purge.yml`（部署完成后自动跑，也可手动触发）；
  它只刷新 DCDN，不刷新 GitHub/Fastly 边缘缓存。

## 自动发版

`publish.yml` 在每次推送到 `main` 时递增版本号（patch 满 50 进位 minor、minor 满 50 进位 major）、
发 GitHub Packages、回写 `package.json` 版本号、建 Release + tag。发版提交带 `[skip ci]`，
不会重复触发 Pages 部署。回写用内置 `GITHUB_TOKEN`，这要求 `main` 上没有会拦住它的
规则集 —— 原来那条 `main` 规则集已删除，仓库当前**没有任何分支保护**；若重新建规则集，
必须同时把回写换成 PAT 或接入带 bypass 权限的身份，否则发版会红。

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
