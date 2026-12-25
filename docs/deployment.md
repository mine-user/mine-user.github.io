# 部署与发布

## 架构总览

```text
源码 push → main
 ├─ main.yml       → bun install → bun run build（output: 'export'）→ 供应链证明 → GitHub Pages
 ├─ publish.yml    → 版本号 +1 → 发 GitHub Packages → 回写版本号 → 建 Release
 └─ dcdn-purge.yml → 部署完成后刷新火山引擎 DCDN 缓存

访客
 ├─ 境内 → DNS 中国内地线路 → 火山引擎 DCDN（回源 GitHub Pages）
 └─ 境外 → 直接访问 GitHub Pages
```

站点只有**一种**部署形态：GitHub Pages 静态托管。`next.config.ts` 固定 `output: 'export'`，
产物是一批 HTML + 静态资源，没有服务端运行时 —— 没有 API 路由、没有中间件、没有响应头，
所有需要「先算再返回」的能力都改成构建期生成或浏览器端完成（见 `docs/modules.md`）。

## GitHub Pages（唯一对外形态）

- **域名**：在仓库 Settings → Pages 的「Custom domain」里填 `www.zhang-wentao.tech`。
  Actions 形态的 Pages 把域名记在仓库设置里，**仓库内没有 `CNAME` 文件**（那是旧的分支部署形态才会自动生成的文件），
  换域名要改设置，不是改文件。正式地址是域名根路径，CI 注入 `NEXT_PUBLIC_BASE_PATH=''`；
  子路径部署时才需要非空前缀。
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

- 裸域 → `www` 的跳转在 DNS / 托管平台侧配置。站点没有服务端，`src/proxy.ts` 时代的
  中间件级跳转已移除，浏览器版本过低检查改由首帧脚本 `src/scripts/browser-check.js` 完成
  （跳转目标见 `SITE_BROWSER_UNSUPPORTED_PATH`）。
- 境内加速：DNS 中国内地线路指向火山引擎 DCDN，源站填 GitHub Pages 地址，回源保留原 Host。
- 缓存规则只对 `/_next/static/*` 配「忽略源站 TTL」；HTML 必须保持短 TTL，
  否则会长期停在旧版本（旧 HTML 引用的旧哈希资源在 Pages 上已不存在）。
- 刷新缓存的唯一入口是 `.github/workflows/dcdn-purge.yml`（部署完成后自动跑），
  不在控制台手工提交。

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
6. 随机打一个不存在的路径，返回 404 页而不是空白。
