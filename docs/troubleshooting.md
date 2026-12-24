# 排障

## 常见故障

| 现象 | 排查方向 |
| --- | --- |
| 留言返回 502 | `NOTIFY_WEBHOOK_URL` 是否可访问、是否能在 8 秒内返回 2xx |
| Live2D 不显示 | `src/vendor/live2d/assets/` 是否完整构建；浏览器是否支持 WebGL |
| 打赏下单 502 | 私钥格式（换行是否正确还原）、证书序列号、AppID 与商户号是否绑定、`ALIPAY_SELLER_ID` 是否与收款账号一致 |
| 改了配置不生效 | `src/config/site/` 在构建期求值，需重新部署；境内还要等 DCDN 缓存过期或手动刷新 |
| 音乐胶囊不显示 | `SITE_MUSIC.enabled` 是否为 `true`、桌面宽度是否 ≥640px、`public/music/playlist.json` 是否非空（先放歌到 `music-source/` 再 `bun run music:import`） |
| 没声音 / 自动切歌 | `public/music/audio/` 下文件是否存在、格式是否被浏览器支持（推荐 mp3 / m4a）；缺失时会提示并跳过 |
| 歌词不显示 | `public/music/lyrics/<id>.lrc` 是否与曲目 ID 同名、是否为有效 LRC |
| Pages 版留言失败 | 看弹窗提示（已映射飞书错误码：`19001` 地址无效、`19021` 签名校验失败、`19022` IP 白名单拦截、`19024` 关键词不匹配）；再确认 Pages 构建是否注入了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL`（构建期求值，改完要重跑 `main.yml`）；`NETWORK_ERROR` 多为浏览器插件或 CSP 拦住了 `https://open.feishu.cn`（对外就是 Pages 静态版，这条是生产留言的唯一通路） |

### Pages 静态版与 Vercel 预览的差异

| 能力 | Pages 静态版（对外） | Vercel 预览（全栈） |
| --- | --- | --- |
| 打赏 | 聚合收款码，无站内确认 | 微信 / 支付宝官方收银台，自动确认到账 |
| 留言 | 浏览器直连飞书机器人，未配置则禁用 | `POST /api/contact`，服务端限流与协议适配 |
| 音乐 | 本地曲库 | 本地曲库 |
| API | 无（构建前删除） | 有 `/api/*` |
| 响应头 | 无法自定义（CSP 走 `meta`） | 由 `next.config` 的 `headers()` 下发 |

## CDN 缓存与分流

| 现象 | 排查方向 |
| --- | --- |
| 境内访问 421 / 404 / 证书错误 | DCDN 回源 Host 与 SNI 必须是站点域名；源站填 GitHub Pages 地址，协议 HTTPS |
| 境内页面滞后于境外 | DCDN 缓存了 HTML：HTML 规则设成不缓存或 TTL ≤ 60 秒，不要对 `/*` 设强制长 TTL |
| 新版本推不下去 | `/service-worker/sw.js` 命中了缓存：确认响应头是 `no-cache, no-store`，并在 DCDN 对该路径加「不缓存」兜底 |
| 境内限流误伤 / 微信下单 IP 是节点 IP | 只有回源 Vercel 时才走这条链路：确认 `DCDN_ORIGIN_SECRET` 与回源头一致且带了 `x-dcdn-client-ip`；回源 Pages 时生产没有服务端限流 |
| 发版后几分钟内出现 404（`_next/static` 旧哈希） | 旧 HTML 还在浏览器 / DCDN 里，而 Pages 只保留最新一次部署，旧哈希文件已被删。HTML 设不缓存，发版后刷新 HTML 目录 |
| 新浏览器被拦在「版本过低」页 | 点兜底页底部「仍要继续访问」（`?browser-check-continue=1`，`proxy.ts` 种会话 Cookie 放行）；批量误判需调 `SITE_BROWSER_MINIMUMS` 或补 `browser-support.ts` 的 UA 解析 |
| 支付回调异常 | 对外是 Pages 静态版，没有 `/api/*`，回调只在 Vercel 全栈预览里能跑通；生产打赏走聚合收款码 |
| DNS 改了不生效 | 免费版 TTL 最小 600 秒，等 10 分钟以上再复核 |

## iOS 主屏（PWA）相关问题

- **底部出现一条与页面不同的深色直条**：已知原因是从外部 App 返回后 iOS 报的 `100lvh` 偏小，固定背景容器没铺满。修复在 `src/styles/index.css` 的 `html.ios-standalone .detroit-background` 最小高度补偿。验证时必须把主屏应用**从后台完全划掉再打开**，否则仍在跑旧 JS / 旧 CSS。
- **改了样式但手机上没变化**：PWA 由 Service Worker 接管，先确认版本号变化、SW 已 Activated，再强制关闭重开。
