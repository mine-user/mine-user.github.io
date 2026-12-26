# 功能模块

站点是纯静态产物，所有模块都必须在「构建期算完」或「浏览器端跑完」这两条边界内实现。

## 联系表单与通知

- **前端**：`src/features/contact/`（react-hook-form + zod + 蜜罐字段）。提交时由浏览器直接 POST 到站长配置的机器人 Webhook，签名（飞书「签名校验」）在浏览器内用 WebCrypto 计算，见 `src/config/site/contact.ts`。未配置 Webhook 时入口给出明确提示，不发注定失败的请求。
- **通知适配**：`src/lib/notify/providers.ts` 按 Webhook 主机名自动识别飞书 / 钉钉 / 企微机器人协议，其余按通用 JSON POST；同一份构造逻辑也负责访客文本消毒（`toBotSafeText`）。

## 打赏（聚合收款码）

- **入口**：`src/features/profile/links.config.ts` 的 `ACTION_LINKS`（`donate`），与留言并列，属于固定入口。
- **弹窗**：`src/features/donate/donate-dialog.tsx`，纯静态零后端——
  - 电脑端：用仓库自带的 `src/vendor/qrcode` 把 `DONATION_AGGREGATE_PAY_URL`（拉卡拉聚合收款码的识别结果）在浏览器里画成二维码，微信 / 支付宝扫码都能付；
  - 移动端：按 UA 识别微信 / 支付宝 / 其他手机浏览器，一键跳转同一个收银链接。
- **到账**：由微信 / 支付宝 App 自行提示，本站不轮询、不落库——静态托管没有服务端可做回调。
- **换码**：改 `src/config/site/donation.ts` 的默认值，或用 `NEXT_PUBLIC_DONATION_PAY_URL` 覆盖（构建期求值）。

## 音乐胶囊

- **曲库目录** `public/music/`（由 `bun run music:import` 从 `music-source/` 生成，已 gitignore；`dev` / `build` 前自动生成）：
  - `audio/` 音频（`.mp3` / `.m4a` / `.aac` / `.ogg` / `.wav` / `.flac`），文件名（不含扩展名）即曲目 ID；
  - `audio/<id>.json` 可选元数据 `{ "title", "artist", "album" }`；
  - `covers/` 同名封面（`.jpg` / `.jpeg` / `.png` / `.webp`）；
  - `lyrics/` 同名歌词 `<id>.lrc`；
  - `playlist.json`、`lyrics.json` 由导入脚本生成，**不要手改**。
- **导入器** `tooling/music/import-local.ts`：把有授权的音频 / 歌词 / 封面 / 元数据按 `music-source/<歌曲>/` 放好，再跑 `bun run music:import`；只扫描现有曲库可加 `--scan`。脚本**不做任何网络请求**，也不抓取三方音乐平台音频。
- **QQ 音源**：`.github/workflows/qq-music-snapshot.yml` 每小时运行 `tooling/music/fetch-qq-toplist.py`，检查并刷新 `QQ_MUSIC_CREDENTIAL`，随机/沿用热门榜并解析短期 MP3 地址，提交 `music-source/qq-playlist.json`；`import-local.ts` 构建时将其复制到 `public/music/qq-playlist.json`。凭证只存在 GitHub Actions Secret；浏览器不接触 Cookie 或 refresh_token。
- **播放器** `src/features/music/music-player.tsx`：并行读取 `/music/playlist.json` 与 `/music/qq-playlist.json`，用本地 `<audio>` 播放；本地歌词按 `lyrics.json` 的 id → LRC 映射解析；文件缺失、QQ 临时地址失效或格式不支持时提示并自动切下一首。无可用音频的 QQ 曲目可通过官方详情页兜底打开。
- **Service Worker**：音频请求（`destination === 'audio'`）不经过 SW，交给浏览器原生缓存与 Range 请求。

## PWA / Service Worker

- `src/app/service-worker/[path]/route.ts`：`createSerwistRoute` 在构建期用 esbuild 编译 `src/app/sw.ts`，注入 `.next/static`（字体、图标、启动图、Live2D 模型，**不含 HTML 与 JS chunk**）与 `/offline-fallback.html/` 预缓存清单，从 `/service-worker/sw.js` 提供。JS chunk 带内容哈希，交给 `runtimeCaching` 的 `CacheFirst` 按需接管：HTML 不进预缓存，离线导航只剩兜底页，install 阶段替用户预先下完整站 JS 没有收益。
- `main.yml` 在构建后把 `sw.js` 与 `sw.js.map` 复制到 `out/` 根目录，以 `/sw.js` 提供，避免 scope 被 `/service-worker/` 限制。
- `src/app/offline-fallback.html/page.tsx`：离线兜底页，规范地址带尾斜杠 `/offline-fallback.html/`。
- `src/app/browser-unsupported.html/route.ts`：浏览器过低提示页（零 JS、零框架），规范地址 `/browser-unsupported.html`；跳转由首帧脚本 `src/scripts/browser-check.js` 触发，两边共用 `SITE_BROWSER_UNSUPPORTED_PATH`。
- `src/config/site/pwa.ts` 的 `SITE_PWA` 是 SW 路径、预缓存、CSP 白名单的唯一数据源，页面 CSP 由 `src/lib/csp.ts` 据此组装。
- `src/features/pwa/pwa-registration.tsx`：仅生产环境注册 SW，先清理旧 SW 注册与旧缓存。
- iOS 主屏全屏下视口高度会因从外部 App 返回而变化，固定背景容器用 `100lvh` 定高时会短一截；`src/styles/index.css` 中 `html.ios-standalone .detroit-background` 的最小高度补偿了 `--safe-top` 的负偏移，改这块时务必在 iPhone 主屏模式复测。

## 安全与反滥用

- CSP 由 `layout.tsx` 的 `<meta http-equiv>` 下发（静态托管没有响应头通道），指令拼装集中在 `src/lib/csp.ts`，白名单来自 `SITE_PWA.csp`；`frame-ancestors` 一类只在响应头生效的指令不生成。
- 页面无服务端：表单只有前端 zod 校验 + 蜜罐 + 机器人侧签名校验，没有服务端限流，异常提交由机器人平台与飞书关键词规则兜底。
- 依赖全部内置在 `src/vendor/`（带 `manifest.json` 与 `PROVENANCE.md` 记录版本来源），不经过 npm 运行时拉取。
