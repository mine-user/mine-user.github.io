# 排障

> **2026-12-27 迁移状态**：生产边缘已切到腾讯云 EdgeOne，DNS 为 `*.eo.dnse0.com`，EdgeOne 免费证书、HTTP→HTTPS 301、`/_next/static/*` 长缓存和 EdgeOne 刷新工作流均已配置。腾讯云密钥尚未配置/真实刷新任务尚未验证；仓库内旧 DCDN 刷新代码与回滚步骤已移除，详见 [edgeone-migration.md](./edgeone-migration.md)。

站点是纯静态产物：任何「服务端」问题都不存在，排查范围只有构建期、静态托管与浏览器三层。

## 常见故障

| 现象 | 排查方向 |
| --- | --- |
| 留言提交失败 | 看弹窗提示（已映射飞书错误码：`19001` 地址无效、`19021` 签名校验失败、`19022` IP 白名单拦截、`19024` 关键词不匹配）；再确认构建是否注入了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`（构建期求值，改完要重跑 `main.yml`）；`NETWORK_ERROR` 多为浏览器插件或 CSP 拦住了 `https://open.feishu.cn` |
| 留言入口提示「通道尚未配置」 | `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` 为空或不是 http(s) 地址 |
| Live2D 不显示 / 长时间停在「虚拟形象加载中」 | `src/vendor/live2d/assets/` 是否完整构建；浏览器是否支持 WebGL（不支持会直接显示「虚拟形象暂未加载」且没有重试按钮，这是预期降级）。弱网或边缘冷节点下模型纹理、Cubism Core 可能迟迟不返回：形象初始化有超时看门狗（默认 8 秒，省流量或 2G/3G 下 18 秒），超时先自动重试一次（重试前清掉 SW 里缓存的形象资源，并摘掉 Pixi 全局纹理缓存里的坏纹理），仍失败才停到「点击重试」按钮。Chunk 拿不到时 `features/avatar/avatar-error-boundary.tsx` 把错误收在形象区域内，不会连带卸载整页；旧 HTML 引用已删哈希的恢复仍由首帧脚本带 `_r` 重新导航兜底 |
| 改了配置不生效 | `src/config/site/` 在构建期求值，需重新部署；EdgeOne 侧检查节点缓存与 `edgeone-purge.yml` 运行结果 |
| 音乐胶囊不显示 | `SITE_MUSIC.enabled` 是否为 `true`、桌面宽度是否 ≥640px、`public/music/playlist.json` 是否非空（先放歌到 `music-source/` 再 `bun run music:import`） |
| 没声音 / 自动切歌 | `public/music/audio/` 下文件是否存在、格式是否被浏览器支持（推荐 mp3 / m4a）；缺失时会提示并跳过 |
| 歌词不显示 | `public/music/lyrics/<id>.lrc` 是否与曲目 ID 同名、是否为有效 LRC |
| 页面控制台报 CSP 拦截 | 新加的跨域资源要先进 `SITE_PWA.csp`（或留言 Webhook 的 `CONTACT_WEBHOOK_ORIGIN`），再重新构建；`meta` 形态的 CSP 不认 `frame-ancestors`，别往那里写 |
| 发版在「回写版本号」失败 | 先看 GraphQL 错误：`expectedHeadOid` 冲突就重试；`Repository rule violations` / `Changes must be made through a pull request` 说明当前令牌不能绕过 `main` 规则集。内置 `GITHUB_TOKEN` 不能加入仓库规则集 bypass，应改用已加入 bypass 列表且有 Contents 写权限的 `MUSIC_GITHUB_APP_*` 令牌。签名由 GitHub 完成，不需要 PAT 或本地 GPG 私钥 |
| 回写成功后创建 Release 报 `unknown revision ...^` | GraphQL 提交只存在于远端，本地没有该 commit 对象；创建 Release Notes 前需 `git fetch` 最新 `main` 引用。工作流已在 Release 步骤自动补拉取 |
| 打赏二维码扫不出收银台 / 收银台 404 | 聚合收款码链接失效或被平台换过：改 `src/config/site/donation.ts` 默认值，或用 `NEXT_PUBLIC_DONATION_PAY_URL` 覆盖；构建期求值，改完要重新部署 |
| 页面上多出扩展的工具栏 / 悬浮球，或首屏被挤歪 | 站点无法禁止扩展运行（扩展权限高于页面），只能保证扩展改变不了站点布局，见下节「浏览器扩展」：浏览器扩展插进 body 的容器会被排除出布局，本站节点不受影响 |

## CDN 缓存与分流

| 现象 | 排查方向 |
| --- | --- |
| www 经 EdgeOne 出现 421 / 404 / 证书错误 | 检查 EdgeOne 加速域名的源站是否为 `mine-user.github.io`、协议 HTTPS 443、回源 Host 是否为 `www.zhang-wentao.tech`，并查看 EdgeOne 回源日志 |
| EdgeOne 节点短暂 TLS 超时或握手失败 | 证书部署和节点生效可能有分钟级差异；换多个公共 DNS 解析出的 EdgeOne IP 与多个节点验证。若只有个别 IP 超时，优先等待边缘部署收敛，不要立即回滚 DNS |
| 裸域没有跳转到 www，或裸域直接返回站点内容 | 当前 EdgeOne 透传 GitHub 的裸域 `301`，因此应检查回源 Host 是否为裸域、GitHub Pages Custom domain 是否仍为 www，以及 EdgeOne 是否新增了跟随重定向或边缘跳转规则。若改为 EdgeOne 自身规则跳转，必须显式保留 path、query 与 hash，并明确状态码 |
| GitHub Pages 显示 DNS 检查失败或 Enforce HTTPS 不可用 | 当 `www` CNAME 指向 EdgeOne 时这是预期状态；访客 HTTPS 由 EdgeOne 证书负责。只有临时把 DNS 切回 GitHub 才能让 GitHub 重新验证并签发/强制 HTTPS，完成后应恢复 EdgeOne CNAME |
| HTTP 请求没有升级到 HTTPS | 确认 EdgeOne「站点加速 → HTTPS → 强制 HTTPS」已开启且为 301；若只在规则引擎配置，检查规则是否被更高优先级规则覆盖。HTTP→HTTPS 与裸域→www 是两段跳转，不要互相替代 |
| `mine-user.github.io` 仍跳到旧裸域、HTTP 或旧参数 | 这是 GitHub/Fastly 边缘缓存或旧 Pages Custom domain 配置；EdgeOne 刷新不能清理它。等待 GitHub 缓存自然过期，或修改/重新保存 Pages 域名促使配置生效。首帧 JS 只能在 HTML 到达后兜底，不能拦截边缘 301 |
| 境内页面滞后于境外 | 先看 EdgeOne 是否缓存了 HTML：HTML、`sw.js`、`robots.txt` 不应匹配 `/_next/static/*` 的 365 天长 TTL。若只有旧哈希资源仍返回短缓存头，可能是规则发布前已缓存的边缘对象，可刷新该 URL 或等待旧对象过期；新资源应返回长 `Cache-Control` 且二次请求为 `EO-Cache-Status: HIT` |
| 新版本推不下去 | HTML 已被 EdgeOne 规则「HTML 文档浏览器每次校验」改成 `max-age=0, must-revalidate`，浏览器每次导航都会回边缘校验；节点侧仍是 30 分钟缓存并在部署后刷新。若仍读到旧版，先查 EdgeOne 是否给 `/*` 配了强制缓存（`/sw.js` 一旦被边缘按长 TTL 缓存，客户端会长期停在旧版），再刷新该 URL |
| 改了 EdgeOne 配置但头部没变 | 配置下发和节点生效有延迟；验证时加 `?cb=<时间戳>` 制造新缓存键，或在 EdgeOne 控制台刷新对应 URL。随机 query 还可能影响 EdgeOne 缓存键，需确认 query 忽略策略 |
| `edgeone-purge.yml` 显示成功但 EdgeOne 没刷新 | 未配置 `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY` 时脚本会跳过并以成功退出；检查 Actions 日志是否出现“未配置”，并到 EdgeOne 控制台确认 `CreatePurgeTask` 任务记录。已配置密钥且日志出现 `JobId`、失败 0 个时，才表示接口提交成功 |
| Jamendo 快照更新后仍读到旧 JSON/LRC | 检查 `edgeone-purge.yml` 日志中的“变更音乐文件数”和最终 URL 清单；若上一版 Pages 产物下载失败，工作流会回退刷新当前 `music/` 下的 JSON/LRC。`music/lyrics/<id>.lrc` 等非哈希路径不会因文件名变化而自动绕过边缘缓存 |
| 发版后十分钟内出现 404（`_next/static` 旧哈希） | 旧 HTML 还在浏览器里，而 Pages 只保留最新一次部署，旧哈希文件已被删。首帧脚本会兜底：脚本 / chunk 加载失败时带 `_r` 重新导航一次拿新 HTML（`sessionStorage` 10 秒冷却，防循环）。要缩短窗口只能让 HTML 更短命，或把静态资源拆到独立域名 |
| 控制台报「`…css was preloaded using link preload but not used`」，且文件名是上一版的哈希 | 这是一份旧文档（标签页在发版前打开、或从 bfcache 恢复）在引用已被删掉的 CSS，新构建里不会再出现该哈希。SW 侧已开 `skipWaiting` + `clientsClaim`：新版本一激活就接管，页面侧 `features/pwa/sw-update-recovery.ts` 会接住 `controllerchange` 自动刷新一次（60 秒冷却；焦点在输入框或有弹窗时最多让路 45 秒）。仍看到旧哈希说明这个标签页一直没换过文档，`Ctrl+F5` 一次即可；SW 激活时还会删掉上一版遗留的 `serwist-precache-*` 缓存包。HTML 现在被边缘规则改成 `max-age=0, must-revalidate`，规则下发之后的新部署不会再制造这个时间窗 |
| 新浏览器被拦在「版本过低」页 | 点兜底页底部「仍要继续访问」（`?browser-check-continue=1`，脚本写会话 Cookie 放行）；批量误判需调 `SITE_BROWSER_MINIMUMS` 或补 `browser-support.ts` 的 UA 解析 |
| DNS 改了不生效 | TrafficRoute 记录 TTL 为 600 秒，公共递归 DNS 可能等待 10 分钟以上；`www` 与裸域是两条独立记录、两个 EdgeOne 域名，改一条不会自动同步另一条。可用 `1.1.1.1`、`8.8.8.8`、`223.5.5.5` 分别核对 |
| 裸域跳转带了旧 query 或路径丢失 | 检查 GitHub 返回的 `Location` 是否保留 `path + query + hash`，以及 EdgeOne 是否缓存了早期错误重定向；用随机 `?cb=<时间戳>` 制造新缓存键并刷新对应 URL。EdgeOne 刷新不能清理 GitHub/Fastly 缓存 |

## 浏览器扩展

站点跑在访客的浏览器里，**没有办法阻止扩展加载，也不能强行删掉扩展注入的 UI**——扩展权限高于页面，CSP 也管不住 `content_scripts`。能做的只有让扩展改变不了本站表现，目前靠两层：

1. `src/app/layout.tsx` 把整棵站点树收在一个外壳 `div.site-root` 里（`display: contents`，不生成盒子，布局与直接把节点写在 body 里一致），并给 `<body>` 加了 `suppressHydrationWarning`：扩展常在水合前改 body 的属性或内联样式，这类差异会让 React 判定水合失败、把整棵 body 树重建一遍。
2. `src/styles/index.css` 里一条白名单规则：

   ```css
   body
     > :not(.site-root):not([data-slot]):not(script):not(style):not(link):not(meta):not(
       template
     ):not(noscript):not(next-route-announcer):not(nextjs-portal) {
     display: none !important;
   }
   ```

   站点自己的节点都在 `.site-root` 里，弹窗 / 遮罩 / Tooltip 都是挂在 body 上的 Portal 并带 `data-slot`，所以白名单之外直接挂在 body 上的元素**只可能来自扩展**——工具栏、悬浮球、字幕条、阅读遮罩会抢首屏高度、把形象画布挤歪，一律排除出布局。

不用 JS 判断的原因：靠「body 出现时快照 + 之后新增即外来」的时序启发式在实测里翻过车——一次水合失配会让 React 把整棵 body 树重建一遍，本站节点以「新增」的身份再出现，被误判后整片内容会被隐藏。白名单是结构事实，与水合、注入时机都无关。

已知边界（都是「不做」，不是「没做完」）：

- 扩展改写已有的本站节点（例如改写文案、塞广告进正文）识别不了，那和站点自己渲染的结果无从区分。
- 扩展用 inline `!important` 强行覆盖样式时，本条规则可能压不住。
- `<head>` 里注入的 `script` / `style` / `link` 一律不碰：可能承担无障碍、阅读辅助职责，删掉会伤害真实用户。
- 要连扩展的视觉效果一起关掉，只能由访客自己禁用扩展，或用不支持扩展的内核打开。

排查方法：打开 DevTools 看 `document.body` 的直接子元素，除 `.site-root`、带 `data-slot` 的 Portal、`script` / `next-route-announcer` 之外的节点就是被这条规则隐藏的扩展节点。

## iOS 主屏（PWA）相关问题

- **底部出现一条与页面不同的深色直条**：已知原因是从外部 App 返回后 iOS 报的 `100lvh` 偏小，固定背景容器没铺满。修复在 `src/styles/index.css` 的 `html.ios-standalone .detroit-background` 最小高度补偿。验证时必须把主屏应用**从后台完全划掉再打开**，否则仍在跑旧 JS / 旧 CSS。
- **改了样式但手机上没变化**：PWA 由 Service Worker 接管，先确认版本号变化、SW 已 Activated，再强制关闭重开。
