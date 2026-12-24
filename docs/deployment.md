# 部署与发布

## 架构总览

```text
用户（www.zhang-wentao.tech）
 ├─ 境内 → 火山引擎 DCDN → 回源 GitHub Pages（HTTPS 443，Host 与 SNI 为站点域名）
 └─ 境外 → GitHub Pages（静态导出，Fastly 边缘）

Vercel
 └─ 只出 PR 预览（全栈形态，含 /api/*），不接生产域名

GitHub Actions
 ├─ main.yml       → GitHub Pages 静态导出（对外形态：无 /api，打赏用聚合收款码）
 ├─ dcdn-purge.yml → 上一步成功后刷新 DCDN 的 HTML（workflow_run 触发）
 └─ publish.yml    → type:check + lint + 版本号递增 + GitHub Packages + Release
```

- **GitHub Pages 是唯一对外形态**：`output: 'export'` 的纯静态产物。境内访客经 DNS 中国内地线路进入 DCDN、由 DCDN 回源 Pages；境外访客直连 Pages。访问任意 `/api/*` 都是 404，服务端能力只在预览环境存在。
- **静态版的功能差异**：打赏用聚合收款码（电脑端二维码、移动端识别环境跳转）；留言在配置 Webhook 后由浏览器直连；音乐播放本地曲库。
- **Vercel 只做预览**：PR 触发 Preview 构建，保留全栈形态与 `/api/*` 供验证，不绑定生产域名（规则集停用前由 `required_deployments` 依赖它，现在只作人工验证参考）。
- **自动发版**：push `main` 即递增版本、发布到 GitHub Packages（`@mine-user/personal-site-nextjs`）并创建 Release。

## Vercel（仅预览）

- `vercel.json`：`bunVersion: "1.4.x"` + `installCommand: "bun install --frozen-lockfile"`，构建命令走 `package.json` 的 `build`。
- **不要写 `engines.node`**：会覆盖 `bunVersion`，导致构建告警、函数仍跑在 Node 上。
- Settings → Environment Variables 配置服务端变量，Preview 环境必须覆盖；`DCDN_ORIGIN_SECRET`、微信 / 支付宝那组密钥只有在回源 Vercel 时才有意义。
- 不要把生产域名绑回 Vercel：生产流量全部走 Pages，绑上去会和 Pages 抢同一个 Host。

## GitHub Pages（对外形态，`.github/workflows/main.yml`）

- 触发：push `main` / `workflow_dispatch`；`environment: pages-build`。
- 步骤：`bun install --frozen-lockfile` → 删除 `src/app/api` → `bun run build`（注入 `NEXT_STATIC_EXPORT=1`、`NEXT_PUBLIC_SITE_DEPLOY=pages`、`NEXT_PUBLIC_BASE_PATH=''`、`BUILD_ID=github.sha`，以及可选的留言 Webhook）→ 把 `out/service-worker/sw.js` 与 `.map` 复制到 `out/` 根目录（避免 scope 被 `/service-worker/` 限制）→ `touch out/.nojekyll` → 上传并部署。
- 前置条件：Settings → Pages → Source 选「GitHub Actions」；如需 Pages 版留言，配置 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`（构建期求值，改完变量要重跑工作流）。
- **Pages 不能自定义响应头**：`output: 'export'` 会丢掉 `next.config` 的 `headers()`，构建日志里就有 `Specified headers will not automatically work with output: export` 的警告。页面 CSP 由 `src/lib/csp.ts` 经 `meta` 下发，缓存控制只能在 DCDN 侧做。
- **每次部署会替换整站**：Pages 只保留最新一版，上一版的带哈希文件（`_next/static/**`）直接消失。HTML 一旦被缓存，旧页面就会去要已经不存在的旧哈希资源，表现为发版后几分钟内的 404 与「preload 了但没用到」警告。

## 自动发版（`.github/workflows/publish.yml`）

- 触发：push `main` / `workflow_dispatch`（可选 `increment`：patch / minor / major）；`concurrency: main-release`。
- gate 作业跳过 HEAD 标题含 `[skip ci]` 或 `[skip release]` 的提交（即版本号自动提交）。
- 版本规则：patch / minor 满 50 进位；若算出的版本在 GitHub Packages 已存在则继续 +1（自愈）。
- 步骤：安装依赖 → `type:check` → `lint` → 写入 `npm.pkg.github.com` 凭证 → 算版本 → 改写发布元数据（`name` 改为 `@mine-user/personal-site-nextjs`，删除 `private`）→ `npm publish` → 回写版本号并推送（`chore(release): vX.Y.Z [skip ci]`，推送前 `fetch + rebase origin/main` 并重试 3 次）→ `gh release create`。
- 前置条件：Actions → General → Workflow permissions 设为 Read and write；回写版本号用内置 `GITHUB_TOKEN`，不需要任何仓库 secret。前提是仓库规则集（Settings → Rules）里的 `main` 保持**已禁用**：内置 Actions App 无法加入规则集的 bypass 名单（UI 无此项，API 会报 `Actor GitHub Actions integration must be part of the ruleset source or owner organization`），规则集一旦重新启用，回写会在**发包之后**被拒（该版本号作废，下次运行按自愈逻辑自动补号）。

## 火山 DCDN 与 DNS 智能解析

- DNS 同一主机名分线路：中国内地 CNAME 到 DCDN 加速域名；其余线路与默认线路指向 GitHub Pages。自定义域名证书由 GitHub 签发，默认线路不要指回 DCDN，否则验证链路绕回自己。
- DCDN：源站填 GitHub Pages 地址（`mine-user.github.io`）、回源协议 HTTPS 443、回源 Host 与 SNI 均为 `www.zhang-wentao.tech`。
- **缓存配置（按路径）**：火山只有「默认策略 / 强制缓存 / 源站优先」三档，没有「不缓存」，所以做法是「只给带 hash 的静态资源配规则 + 关掉自适应缓存」：
  - 缓存规则只加一条：目录 `/_next/static/`，**强制缓存 365 天**（忽略源站 TTL，只作用于边缘）；
  - 自适应缓存**保持未开启**，否则边缘会跟着 Pages 的 `max-age=600` 把 HTML 也缓存住；
  - HTML、`/sw.js`、`robots.txt` 等不匹配任何规则 + 自适应缓存关闭 = 边缘不缓存，每次回源。
- **HTTP 响应头（高级配置）保持未开启**：这一项是域名级、整站生效，控制台只给「操作类型 / 名称 / 取值类型 / 取值 / 跨域校验」五列，没有路径或后缀条件；DCDN 也没有别处能按路径下发响应头。早期做法（设置 `Cache-Control: no-cache` + 删除 `ETag`）已按实测推翻：
  - 缓存规则的「强制缓存」不改写给浏览器的响应头 —— 关掉这一项后，`/_next/static/**` 返回的仍是 Pages 的 `max-age=600`（带参数绕开缓存键实测）；
  - 火山边缘不做条件回源：带 `If-None-Match` / `If-Modified-Since` 依然回 `200` 全量，不是 `304`，所以「no-cache + 删 ETag」只换来全站零浏览器缓存；
  - 现状：HTML / `sw.js` / `robots.txt` 与 `/_next/static/**` 浏览器侧统一 `max-age=600` + `ETag`（Pages 下发、原样透传），静态资源在边缘命中 365 天；
  - 代价：HTML 也进浏览器缓存 10 分钟，发版后这段窗口内旧 HTML 会要旧 hash，由首帧脚本兜底（`src/components/head-scripts.tsx`：脚本 / chunk 加载失败带 `_r` 重新导航一次，10 秒冷却）。要做「静态资源一年 immutable」得把 `/_next/static` 拆独立加速域名 + `assetPrefix`，当前没做。
- 配置改动下发约几分钟，但对**已缓存的边缘对象**同样生效（响应头按新配置回写），不需要刷新预热。
- `www` 与裸域是两个独立加速域名，缓存与响应头配置**各核一份**，不支持继承。
- 判据只看火山的 `server-timing: cdn-cache;desc=HIT/MISS`；`x-cache` / `age` 是 Pages 那层 Fastly 透传的，不能用来判断火山是否命中。
- **发版后自动刷新（可选）**：HTML 在边缘不缓存、浏览器侧只有 10 分钟，发版已不依赖刷新来推进去。`.github/workflows/dcdn-purge.yml` 由 `workflow_run` 在 Pages 部署
  run 成功后触发（也可手动 `workflow_dispatch`），调 DCDN 的 `CreatePurgePrefetchTask`（`tooling/purge-dcdn.ts`），把这一版产出的 HTML 逐个按
  URL 刷新（`www` 与裸域是两个独立加速域名，DCDN 不支持泛域名刷新，两个域名各刷一份）。只刷 HTML：`_next/static/**` 带内容哈希，新版是全新 URL，刷了也没意义。
  - 需要的 Actions Secrets（缺任一则整个作业静默跳过，不影响部署；此时工作流仍显示 `success`，「刷新预热 → 操作记录」里却是空的，别拿绿勾当刷新成功）：
    - `VOLC_ACCESS_KEY`：IAM 子账号的 Access Key ID；
    - `VOLC_SECRET_KEY`：对应的 Secret Access Key。
    - 该子账号只授「全站加速 → 刷新预热」权限，并把可操作域名限定到本加速域名。
  - 手工补刷：控制台「刷新预热」提交 URL 或目录；或本地先看清单再发：
    `VOLC_ACCESS_KEY=… VOLC_SECRET_KEY=… bun run tooling/purge-dcdn.ts \
    --base https://www.zhang-wentao.tech,https://zhang-wentao.tech --paths-file purge-paths.txt --dry-run`
  - 额度：单次请求上限 1000 个 URL（脚本按 100 一批切分），账号每日有刷新条数上限，
    本站在几十个 HTML 量级，正常发版不会触顶。
- 回源头 `x-dcdn-client-ip` 取 `${client_ip}` 只在回源 Vercel 时有意义；当前回源 Pages，Pages 不读这个头，`DCDN_ORIGIN_SECRET` 那条链路暂时处于未启用状态。
- 鉴权串生成：`openssl rand -hex 32`；哪天把回源切回 Vercel，再把它同时写进 Vercel 环境变量与 DCDN 回源头。

## 上线验证清单

```bash
# 1. 静态版没有服务端接口：期望 404（服务端能力只在 Vercel 预览里）
curl -sI https://www.example.com/api/donate/config | head -1

# 1b. 缓存头：HTML / SW / 静态资源浏览器侧都是 max-age=600 + etag（Pages 下发、边缘透传）；
#     静态资源边缘应命中 HIT。前提：DCDN「高级配置 → HTTP 响应头」保持未开启
curl -sI https://www.example.com/ | grep -iE "cache-control|etag"
curl -sI https://www.example.com/service-worker/sw.js | grep -iE "cache-control|etag"
curl -sI https://www.example.com/_next/static/chunks/<hash>.js | grep -iE "cache-control|etag|server-timing"

# 2. 裸域补 www：期望 308 → https://www.example.com/
curl -sI -H "Host: example.com" http://127.0.0.1:3000/ | grep -iE "^HTTP|^location"

# 3. 旧 UA 兜底：期望 307 → /browser-unsupported.html（no-store 只有 Vercel 侧能给，Pages 版拿不到自定义头）
curl -sI -A "Mozilla/5.0 (Windows NT 6.1) Chrome/90.0 Safari/537.36" https://www.example.com/

# 4. SW 的 CSP 头：只在 Vercel 侧能下发；Pages 版的 sw.js 是静态文件，没有响应头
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
