# 功能模块

## 联系表单与通知

- **前端**：`src/features/contact/`（react-hook-form + zod）。主站提交到同源 `POST /api/contact`，带 IP 限流与蜜罐字段；Pages 版在配置了 `NEXT_PUBLIC_CONTACT_WEBHOOK_URL` 后由浏览器直连飞书机器人（同样的蜜罐校验，签名在浏览器内计算，见 `src/config/site/contact.ts`），未配置时提示「留言功能仅在主站可用」。
- **服务端**：`src/features/contact/server/` + `src/server/notify/`，按 Webhook 主机名自动识别飞书 / 钉钉 / 企微机器人协议，其余按通用 JSON POST；主地址失败时尝试 `NOTIFY_WEBHOOK_FALLBACK_URL`。

## 打赏

### 主站 / 本地

首页弹窗校验金额并生成官方聚合收款码；手机端进入 `/pay` 收银台。收银台读取 `/api/donate/config` 后识别渠道：微信内置浏览器锁定微信 JSAPI，支付宝内锁定支付宝手机网站支付，其他浏览器展示已开通渠道。

| 接口 | 作用 |
| --- | --- |
| `/api/donate/config` | 渠道开关与金额区间 |
| `/api/donate/create` | 下单，返回支付参数或码串 |
| `/api/donate/status` | 支付状态查询 |
| `/api/donate/intent` | 收银台意图判定 |
| `/api/donate/cancel` | 取消订单 |
| `/api/donate/notify` | 微信 / 支付宝回调（验签入口） |
| `/api/donate/wechat/*` | 微信网页授权与 JSAPI 前置 |

启停渠道只需调整环境变量并重新部署；全部未开通时提示「打赏渠道暂未开通」。

### GitHub Pages

改用站长上传的聚合收款码（`DONATION_AGGREGATE_PAY_URL`）：电脑端生成二维码，移动端按 UA 识别微信 / 支付宝并跳转。纯静态、零后端，到账由付款 App 提示，站点不做站内确认。

## 音乐胶囊

- **曲库目录** `public/music/`（由 `bun run music:import` 从 `music-source/` 生成，已 gitignore；`dev` / `build` 前自动生成）：
  - `audio/` 音频（`.mp3` / `.m4a` / `.aac` / `.ogg` / `.wav` / `.flac`），文件名（不含扩展名）即曲目 ID；
  - `audio/<id>.json` 可选元数据 `{ "title", "artist", "album" }`；
  - `covers/` 同名封面（`.jpg` / `.jpeg` / `.png` / `.webp`）；
  - `lyrics/` 同名歌词 `<id>.lrc`；
  - `playlist.json`、`lyrics.json` 由导入脚本生成，**不要手改**。
- **导入器** `tooling/music/import-local.ts`：把有授权的音频 / 歌词 / 封面 / 元数据按 `music-source/<歌曲>/` 放好，再跑 `bun run music:import`；只扫描现有曲库可加 `--scan`。脚本**不做任何网络请求**，也不抓取三方音乐平台音频。
- **播放器** `src/features/music/music-player.tsx`：读取 `/music/playlist.json`（带 `SITE_BASE_PATH` 前缀），用本地 `<audio>` 播放；歌词按 `lyrics.json` 的 id → LRC 映射解析；文件缺失或格式不支持时提示并自动切下一首。
- **Service Worker**：音频请求（`destination === 'audio'`）不经过 SW，交给浏览器原生缓存与 Range 请求。

## PWA / Service Worker

- `src/app/service-worker/[path]/route.ts`：`createSerwistRoute` 在构建期用 esbuild 编译 `src/app/sw.ts`，注入 `.next/static`（字体、图标、启动图、Live2D 模型，**不含 HTML 与 JS chunk**）与 `/offline-fallback.html/` 预缓存清单，从 `/service-worker/sw.js` 提供。JS chunk 带内容哈希，交给 `defaultCache` 的运行时缓存按需接管：HTML 已不预缓存，离线导航只剩兜底页，install 阶段替用户预先下完整站 JS 没有收益。
- Pages 版在 `main.yml` 中把 `sw.js` 与 `sw.js.map` 复制到 `out/` 根目录，以 `/sw.js` 提供，避免 scope 被 `/service-worker/` 限制。
- `src/app/offline-fallback.html/page.tsx`：离线兜底页，规范地址带尾斜杠 `/offline-fallback.html/`。
- `src/app/browser-unsupported.html/route.ts`：浏览器过低提示页（零 JS、零框架），规范地址 `/browser-unsupported.html`；`src/proxy.ts` 与 `src/scripts/browser-check.js` 共用 `SITE_BROWSER_UNSUPPORTED_PATH`。
- `src/config/site/pwa.ts` 的 `SITE_PWA` 是 SW 路径、预缓存、CSP 白名单的唯一数据源，`next.config.ts` 据此生成页面与 SW 两套 CSP。
- `src/features/pwa/pwa-registration.tsx`：仅生产环境注册 SW，先清理旧 SW 注册与旧缓存。
- iOS 主屏全屏下视口高度会因从外部 App 返回而变化，固定背景容器用 `100lvh` 定高时会短一截；`src/styles/index.css` 中 `html.ios-standalone .detroit-background` 的最小高度补偿了 `--safe-top` 的负偏移，改这块时务必在 iPhone 主屏模式复测。

## 安全与反滥用

- 页面 / SW 分层 CSP（`src/lib/csp.ts` + `SITE_PWA.csp`）；`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`、HSTS 由 `next.config.ts` 下发。
- 联系表单按客户端限流（`src/lib/http/rate-limit.ts`）；`src/proxy.ts` 校验 `next-action` 格式。
- DCDN 回源 IP 校验：仅当 `x-dcdn-origin-auth` 与 `DCDN_ORIGIN_SECRET` 一致时，才信任 `x-dcdn-client-ip` 作为访客真实 IP（`src/lib/http/client-ip.ts`）。
- 支付：微信 APIv3 / 支付宝 RSA2 回调验签、无状态订单令牌签名、卖家账号校验。
