# 部署与发布

## 架构总览

```text
用户
 ├─ 境外 → Vercel（全栈，含 /api/*）
 └─ 境内 → 火山引擎 DCDN → 回源 Vercel（HTTPS 443，Host 与 SNI 为站点域名）

GitHub Actions
 ├─ main.yml    → GitHub Pages 静态导出（无 /api，打赏降级为收款码）
 └─ publish.yml → type:check + lint + 版本号递增 + GitHub Packages + Release
```

- **Vercel 单源站**：完整 Next.js 应用，全站只构建、部署一次。境内访客经 DNS 中国内地线路进入 DCDN，DCDN 回源 Vercel；境外访客直连 Vercel。
- **GitHub Pages 静态版**：`output: 'export'`，无 `/api` 动态路由；打赏改为聚合收款码（电脑端二维码、移动端识别环境跳转）；留言在配置 Webhook 后由浏览器直连；音乐播放本地曲库。
- **自动发版**：push `main` 即递增版本、发布到 GitHub Packages（`@mine-user/personal-site-nextjs`）并创建 Release。

## Vercel

- `vercel.json`：`bunVersion: "1.4.x"` + `installCommand: "bun install --frozen-lockfile"`，构建命令走 `package.json` 的 `build`。
- **不要写 `engines.node`**：会覆盖 `bunVersion`，导致构建告警、函数仍跑在 Node 上。
- Settings → Environment Variables 配置服务端变量，Production / Preview / Development 三套都要覆盖。
- Domains 绑定 `www.zhang-wentao.tech` 与裸域；支付回调地址按 `SITE_URL` 拼接，不要在平台侧另写一份。

## GitHub Pages（`.github/workflows/main.yml`）

- 触发：push `main` / `workflow_dispatch`；`environment: pages-build`。
- 步骤：`bun install --frozen-lockfile` → 删除 `src/app/api` → `bun run build`（注入 `NEXT_STATIC_EXPORT=1`、`NEXT_PUBLIC_SITE_DEPLOY=pages`、`NEXT_PUBLIC_BASE_PATH=''`、`BUILD_ID=github.sha`，以及可选的留言 Webhook）→ 把 `out/service-worker/sw.js` 与 `.map` 复制到 `out/` 根目录（避免 scope 被 `/service-worker/` 限制）→ `touch out/.nojekyll` → 上传并部署。
- 前置条件：Settings → Pages → Source 选「GitHub Actions」；如需 Pages 版留言，配置 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`（构建期求值，改完变量要重跑工作流）。

## 自动发版（`.github/workflows/publish.yml`）

- 触发：push `main` / `workflow_dispatch`（可选 `increment`：patch / minor / major）；`concurrency: main-release`。
- gate 作业跳过 HEAD 标题含 `[skip ci]` 或 `[skip release]` 的提交（即版本号自动提交）。
- 版本规则：patch / minor 满 50 进位；若算出的版本在 GitHub Packages 已存在则继续 +1（自愈）。
- 步骤：安装依赖 → `type:check` → `lint` → 写入 `npm.pkg.github.com` 凭证 → 校验 `RELEASE_PAT` → 算版本 → 改写发布元数据（`name` 改为 `@mine-user/personal-site-nextjs`，删除 `private`）→ `npm publish` → 回写版本号并推送（`chore(release): vX.Y.Z [skip ci]`，推送前 `fetch + rebase origin/main` 并重试 3 次）→ `gh release create`。
- 前置条件：Actions → General → Workflow permissions 设为 Read and write；配置 `RELEASE_PAT`（classic 需 `repo` + `workflow`，fine-grained 需 Contents: write），且该账号在规则集 bypass 名单内。缺 `RELEASE_PAT` 时会在**发包前**失败，不会白烧一个不可回退的包版本。

## 火山 DCDN 与 DNS 智能解析

- DNS 同一主机名分线路：中国内地 CNAME 到 DCDN 加速域名；其余线路与默认线路指向 Vercel。**默认线路必须指向 Vercel**，否则证书续期可能失败。
- DCDN：源站填 Vercel CNAME 目标、回源协议 HTTPS 443、回源 Host 与 SNI 均为 `www.zhang-wentao.tech`。
- 回源 HTTP 请求头：`x-dcdn-client-ip` 取 `${client_ip}`；`x-dcdn-origin-auth` 与 Vercel 的 `DCDN_ORIGIN_SECRET` 保持一致。
- 缓存规则「遵循源站」；`/api/*` 与 `/service-worker/sw.js` 设为**不缓存**；缓存键保留完整查询参数；开启智能压缩与动态加速。
- 鉴权串生成：`openssl rand -hex 32`，同时写入 Vercel 环境变量与 DCDN 回源头。

## 上线验证清单

```bash
# 1. 源站缓存头：期望 no-store
curl -sI https://www.example.com/api/donate/config | grep -i cache-control
curl -sI https://www.example.com/service-worker/sw.js | grep -i cache-control

# 2. 裸域补 www：期望 308 → https://www.example.com/
curl -sI -H "Host: example.com" http://127.0.0.1:3000/ | grep -iE "^HTTP|^location"

# 3. 旧 UA 兜底：期望 307 → /browser-unsupported.html 且 Cache-Control: no-store
curl -sI -A "Mozilla/5.0 (Windows NT 6.1) Chrome/90.0 Safari/537.36" https://www.example.com/

# 4. SW 只有一个 CSP 头：期望 1
curl -sI https://www.example.com/service-worker/sw.js | grep -ci content-security-policy

# 5. 本地曲库清单
curl -s https://www.example.com/music/playlist.json | head -c 200
```

浏览器侧（DevTools → Application）：

- Service Workers 中 `/service-worker/sw.js` 处于 Activated；
- Cache Storage 出现 Serwist 预缓存与 `/offline-fallback.html/`；
- 断网刷新首页仍能渲染，未缓存路由显示兜底页；
- 音乐胶囊在桌面宽度可显示、播放、切歌、显示歌词；
- 旧 UA 访问被 307 到 `/browser-unsupported.html`。
