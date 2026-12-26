# 排障

站点是纯静态产物：任何「服务端」问题都不存在，排查范围只有构建期、静态托管与浏览器三层。

## 常见故障

| 现象 | 排查方向 |
| --- | --- |
| 留言提交失败 | 看弹窗提示（已映射飞书错误码：`19001` 地址无效、`19021` 签名校验失败、`19022` IP 白名单拦截、`19024` 关键词不匹配）；再确认构建是否注入了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`（构建期求值，改完要重跑 `main.yml`）；`NETWORK_ERROR` 多为浏览器插件或 CSP 拦住了 `https://open.feishu.cn` |
| 留言入口提示「通道尚未配置」 | `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` 为空或不是 http(s) 地址 |
| Live2D 不显示 | `src/vendor/live2d/assets/` 是否完整构建；浏览器是否支持 WebGL |
| 改了配置不生效 | `src/config/site/` 在构建期求值，需重新部署；境内还要等 DCDN 缓存过期或由 `dcdn-purge.yml` 刷新 |
| 音乐胶囊不显示 | `SITE_MUSIC.enabled` 是否为 `true`、桌面宽度是否 ≥640px、`public/music/playlist.json` 是否非空（先放歌到 `music-source/` 再 `bun run music:import`） |
| 没声音 / 自动切歌 | `public/music/audio/` 下文件是否存在、格式是否被浏览器支持（推荐 mp3 / m4a）；缺失时会提示并跳过 |
| 歌词不显示 | `public/music/lyrics/<id>.lrc` 是否与曲目 ID 同名、是否为有效 LRC |
| 页面控制台报 CSP 拦截 | 新加的跨域资源要先进 `SITE_PWA.csp`（或留言 Webhook 的 `CONTACT_WEBHOOK_ORIGIN`），再重新构建；`meta` 形态的 CSP 不认 `frame-ancestors`，别往那里写 |
| 发版在「回写版本号」失败 | `main` 上又出现了拦住直推的规则集，而回写用的是内置 `GITHUB_TOKEN`（原规则集已删除，此前一直靠「没有规则集」跑通）。要么删掉 / 停用该规则集，要么把回写换成 PAT 或接入带 bypass 权限的身份 |
| 打赏二维码扫不出收银台 / 收银台 404 | 聚合收款码链接失效或被平台换过：改 `src/config/site/donation.ts` 默认值，或用 `NEXT_PUBLIC_DONATION_PAY_URL` 覆盖；构建期求值，改完要重新部署 |

## CDN 缓存与分流

| 现象 | 排查方向 |
| --- | --- |
| www 境内访问 421 / 404 / 证书错误 | www 加速域名的源站填 `mine-user.github.io`、协议 HTTPS 443，回源 Host 与 SNI 都必须是 `www.zhang-wentao.tech` |
| 裸域没有跳转到 www，或裸域直接返回站点内容 | 裸域 DCDN 的回源 Host 应保留 `zhang-wentao.tech`、SNI 关闭、回源重定向跟随关闭；GitHub 会返回 301。若把裸域 Host 改成 www，GitHub 可能直接返回 200，边缘就不再产生裸域跳转。若改为 DCDN 自身规则跳转，则需在 DCDN 明确配置 301、目标 URL、Query 与 Path 保留，不要依赖旧版 URL 重定向默认状态码 |
| GitHub Pages 显示 DNS 检查失败或 Enforce HTTPS 不可用 | 当 `www` CNAME 指向 DCDN 时这是预期状态；访客 HTTPS 由 DCDN 证书负责。只有临时把 DNS 切回 GitHub 才能让 GitHub 重新验证并签发/强制 HTTPS，完成后应恢复 DCDN CNAME |
| `mine-user.github.io` 仍跳到旧裸域、HTTP 或旧参数 | 这是 GitHub/Fastly 边缘缓存或旧 Pages Custom domain 配置；DCDN purge 不清理它。等待 GitHub 缓存自然过期，或修改/重新保存 Pages 域名促使配置生效。首帧 JS 只能在 HTML 到达后兜底，不能拦截边缘 301 |
| 境内页面滞后于境外 | 先看边缘是否缓存了 HTML：缓存规则里不该有覆盖 HTML 的长 TTL（当前只有 `/_next/static/` 一条），自适应缓存要保持未开启，否则边缘会跟着 Pages 的 `max-age=600` 把 HTML 也缓存住 |
| 新版本推不下去 | `/sw.js` 与 HTML 同源站策略：浏览器侧 `max-age=600`，最多滞后 10 分钟；确认 DCDN 没给 `/*` 配强制缓存（SW 一旦被边缘按长 TTL 缓存，客户端会长期停在旧版） |
| 改了 DCDN 配置但头部没变 | 配置下发有分钟级延迟（裸域实测 2–3 分钟）；响应头类改动对已缓存的边缘对象同样生效，不必刷新预热。验证时加 `?cb=<时间戳>` 制造新缓存键，否则 `curl -I` 可能拿到边缘缓存副本 |
| 发版后十分钟内出现 404（`_next/static` 旧哈希） | 旧 HTML 还在浏览器里，而 Pages 只保留最新一次部署，旧哈希文件已被删。首帧脚本会兜底：脚本 / chunk 加载失败时带 `_r` 重新导航一次拿新 HTML（`sessionStorage` 10 秒冷却，防循环）。要缩短窗口只能让 HTML 更短命，但 DCDN 没有按路径下发响应头的能力，得拆独立加速域名 |
| 新浏览器被拦在「版本过低」页 | 点兜底页底部「仍要继续访问」（`?browser-check-continue=1`，脚本写会话 Cookie 放行）；批量误判需调 `SITE_BROWSER_MINIMUMS` 或补 `browser-support.ts` 的 UA 解析 |
| DNS 改了不生效 | 免费版 TTL 最小 600 秒，等 10 分钟以上再复核；注意 `www` 与裸域是两条独立记录/两个 DCDN 域名，改一条不会自动同步另一条 |
| 裸域跳转带了旧 query 或路径丢失 | 检查 GitHub 返回的 `Location` 是否保留 `path + query + hash`，以及 DCDN 是否缓存了早期错误重定向；用随机 `?cb=<时间戳>` 制造新缓存键，并在 DCDN 刷新对应 URL。DCDN 刷新不能清理 GitHub/Fastly 缓存 |

## iOS 主屏（PWA）相关问题

- **底部出现一条与页面不同的深色直条**：已知原因是从外部 App 返回后 iOS 报的 `100lvh` 偏小，固定背景容器没铺满。修复在 `src/styles/index.css` 的 `html.ios-standalone .detroit-background` 最小高度补偿。验证时必须把主屏应用**从后台完全划掉再打开**，否则仍在跑旧 JS / 旧 CSS。
- **改了样式但手机上没变化**：PWA 由 Service Worker 接管，先确认版本号变化、SW 已 Activated，再强制关闭重开。
