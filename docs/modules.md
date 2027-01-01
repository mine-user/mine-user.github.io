# 功能模块

按功能记录「代码在哪、为什么这么写」，配置项本身见 [configuration.md](./configuration.md)。

## 音乐（本地曲库 + Jamendo 快照）

- **播放器** `src/features/music/music-player.tsx`：并行读取 `/music/playlist.json` 与 `/music/jamendo-playlist.json`，通过 `mergeMusicTracks` 按 ID 去重合并；同 ID 时本地音频、封面和元数据优先，Jamendo 字段兜底。播放器用本地 `<audio>` 播放；本地歌词按 `lyrics.json` 的 id → LRC 映射解析；文件缺失、外部音频地址失效或格式不支持时提示并自动切下一首。无可用音频的 Jamendo 曲目可通过官方详情页兜底打开；Jamendo 曲目在歌词面板展示作者、详情页和许可链接。

## PWA 与 Service Worker

- **注册**：`src/features/pwa/pwa-registration.tsx` 用 `@serwist/turbopack/react` 的 `SerwistProvider`，脚本地址是站点根副本 `/sw.js`（`main.yml` 把 `out/service-worker/sw.js` 拷到 `out/sw.js`）。Serwist route 产物在 `/service-worker/`，静态托管会丢掉 `Service-Worker-Allowed: /`，浏览器据此把最大作用域限死在该子目录，所以必须在根注册。`updateViaCache: 'none'`，避免边缘缓存把旧脚本钉住。
- **预缓存**：`src/app/sw.ts` 的 `keepPrecacheEntry` 只收静态资源（`_next/static/**` 下的 CSS、字体、图片、`.moc3`）与离线兜底页。HTML 不进预缓存 —— 文件名不变、内容每版都变，一旦缓存就会长期命中旧页面去要已删除的哈希资源；JS 也不进 —— 带内容哈希，由运行时 `CacheFirst` 按需接管即可。
- **运行时缓存**：`/_next/static/*` 走 `CacheFirst`（`hashed-assets`，240 条 / 365 天，配额超限自动清理）；`request.destination === 'audio'` 完全绕过 SW —— 206 与 `Range` 头无法缓存，转发还会丢头导致 `<audio>` 报 `MEDIA_ERR_SRC_NOT_SUPPORTED`；其余交给 `defaultCache`（文档网络优先）。
- **离线**：`fallbacks` 指向 `/offline-fallback.html`，预缓存与兜底都用带尾斜杠的规范地址，避免落到 301 或 404 让 `precache` 失败。
- **发版跟版**：SW 侧 `skipWaiting` + `clientsClaim` 常开，新版本一激活就接管；页面侧 `src/features/pwa/sw-update-recovery.ts` 接住 `controllerchange` 自动刷新一次，让文档与 SW 同版本。三条收敛：首次 `claim` 只作基线（不在首访白刷）、60 秒冷却（防刷新循环）、焦点在输入框或有弹窗时最多让路 45 秒（不吞正在填的留言）。开关是 `SITE_PWA.reloadOnUpdate`。
- **旧包清理**：`activate` 阶段删除上一版遗留的 `serwist-precache-*` 缓存包。安全判据是先确认「按当前规则算出的 `serwist-precache-v2-<scope>` 确实存在」，Serwist 改命名就跳过，不会误删在用的缓存。
- **迁移清理**：注册前注销 `legacySwPaths`（`/serwist/sw.js`、`/service-worker/sw.js`）并删除 `site-` 前缀的旧缓存；`/sw.js` 是正式注册地址，不能进清理清单。

## 字体与首屏体积

- **两片切分**：`src/styles/index.css` 里两条 `@font-face` 指向 `douyin-sans-copy.woff2`（站点文案，约 100 KB）与 `douyin-sans-rest.woff2`（其余字形，约 700 KB），靠 `unicode-range` 让浏览器只下与当前文字相交的那一片。文案片的字符集由 `tooling/fonts/subset-font.py` 扫描 `src/` 源码与曲库元数据生成。
- **改文案必须重跑脚本**：`python tooling/fonts/subset-font.py --update-css`（需 `fonttools==4.69.1` + `brotli`）。脚本只认跑的那一刻的源码——新增文案里的字若不在文案片，首屏会立刻多下 700 KB「其余片」。2027-01-01 就踩过一次：页脚「隐私政策」四个字是后期加的，没重跑脚本，结果每个首访都白下 713 KB。
- **验证方法**：本地构建后用无缓存浏览首访，`performance.getEntriesByType('resource')` 里只应出现 `douyin-sans-copy.*.woff2`；出现 `rest` 就说明文案片缺字，跑脚本重切。也可以直接查两条 `@font-face` 的 `unicode-range` 是否覆盖新文案。
- **统计分析延后**：`src/components/analytics/clarity-analytics.tsx` 不在首屏注入 Clarity，改为 `load` 之后的 `requestIdleCallback`（2.5 s 超时兜底）或首次 `pointerdown`/`keydown`/`scroll` 时注入，避免为第三方域名多付一次握手、与首屏字体抢带宽。CSP 仍需保留 clarity 相关白名单。

## 隐私政策与弹窗

- **只有弹窗一种形态**：`/privacy/` 独立页面已删除，`src/app/sitemap.ts` 里也不再有该条目。页脚「隐私政策」是 `<button type="button">`，点击打开弹窗；关闭时焦点回落到这个按钮。
- **外壳统一**：与打赏、联系弹窗共用 `components/ui/dialog` + `.site-dialog-content`。隐私弹窗额外挂一个 `--wide` 修饰类，这是唯一允许的宽度变体（宽屏才生效，见下一条）；不要为其他弹窗另造变体。
- **宽屏横版、窄屏竖版**：
  - `≥ 64rem`：弹窗宽 `min(62rem, 100dvw - 两侧留白)`、高 `min(44rem, 可用高度)`，内部左右分栏 —— 左栏放图标、标题、两枚 chip、8 节目录和「关闭」按钮，右栏是独立滚动的正文。目录按钮点击滚到对应 `#privacy-section-<n>`，滚动时按「当前标题已越过右栏顶部 28px」高亮；滚到底时高亮最后一节。
  - `< 64rem`：`.privacy-dialog-aside` 退化成 `display: contents`，标题与「关闭」留在外侧固定，只有 `.privacy-dialog-main` 自己滚（目录隐藏）。
  - `< 64rem` 的排版跟打赏 / 联系弹窗对齐：`icon + 标题` 那行和说明行都是 flex 行，`DialogHeader` 的 `text-center` 管不到，得显式 `justify-content: center`；说明在两枚胶囊上做窄屏改写（去边框底色 + `·` 分隔），收成一行小字，胶囊样式只在宽屏出现。
  - `< 64rem` 的尺寸：宽度 `min(26rem, 100dvw - 两侧留白)`（与打赏、联系弹窗同一套 `--site-dialog-gutter`，三张卡片等宽）；高度只写 `max-height`，上限 `min(36rem, --app-height - 上下安全留白)`。不要改回固定 `height`。
  - 固定头部/底部的做法：`.privacy-dialog-body` 关掉自身滚动，`.privacy-dialog-layout` 与 `.privacy-dialog-main` 各挂 `flex: 1 1 auto; min-height: 0`，正文才拿到确定高度并在内部滚；窄屏「关闭」是居中的小胶囊（浅底 `rgba(255,255,255,0.05)` + 1px 白 12% 边框 + 顶部内高光 + `0 12px 26px -16px` 柔和投影，按下时换成内凹），宽度按内容收而不是整行条；别再改回无边框的 ghost 文字——那样正文滚到底时看不出「出口」。
  - 窄屏 `@media (width < 64rem)` 块必须放在基础 `.privacy-dialog-*` 规则之后、宽屏 `@media (min-width: 64rem)` 之前。放错位置会被基础规则的 `flex: 0 0 auto` 盖掉，表现是弹窗内容溢出被裁掉（当时量到 `body.scrollHeight 1886 / clientHeight 573`），排查过一次。
  - 这套尺寸与 `display-mode`、`ios-standalone` 都无关：PWA 与浏览器里表现一致，别再为 PWA 加专用媒体查询（v0.3.34 加过一轮，v0.3.36 删掉了）。
  - 窄屏正文底部 `padding-bottom: 1.5rem` + 1.25rem 渐隐 `mask-image`：滚到边缘时不像被硬切一刀，滚到底时最后一行也不会变淡。
  - 右栏 `padding-right` 特意放大到 3rem 以上，让正文滚动时不会从右上角关闭按钮底下穿过；改这两处留白时要一起看。
- **正文**：`PrivacySections`（`src/features/privacy/content.tsx`）只保留弹窗排版，`headingAs` 默认 `h3`；更新时间常量是 `PRIVACY_UPDATED_AT`。新增章节会自动进左侧目录（`PRIVACY_SECTION_TITLES` 由 `PRIVACY_SECTIONS` 派生），但 `data-privacy-section` 的 id 是数组下标，删改章节顺序时要顺带核对目录跳转。

## 首帧自愈

- `src/components/head-scripts.tsx` 里的内联脚本：脚本或 chunk 加载失败（`ChunkLoadError` / `Loading chunk` / 动态 import 报错）时带 `_r` 参数重新导航一次，`sessionStorage` 里 10 秒冷却防循环，落地后清掉地址栏参数；自动化环境（`webdriver`、`preview=1`、截图 UA）不介入。
- 该脚本只监听 `<script>` 与动态 import，**不处理 CSS 失败**。旧文档引用了已删除的 CSS 属于「文档过期」，由上一节的 SW 跟版刷新兜底，排障条目见 [troubleshooting.md](./troubleshooting.md)。

## 留言

- **表单**：`src/features/contact/` 用 react-hook-form + zod（`schema.ts`）校验，蜜罐字段是 `website`，正常用户留空、填了即判异常提交；`client.ts` 统一发请求。
- **直连**：浏览器直接 POST 到 `CONTACT_WEBHOOK_URL`（`cache: 'no-store'` + `AbortController` 超时），不经过任何自建后端。飞书按 `timestamp` + `signFeishuRequest` 签名；机器人返回 HTTP 200 也可能业务失败，所以要继续校验响应体的 `code` / `errcode` 再判定成功。
- **错误映射**：飞书错误码（`19001` 地址无效、`19021` 签名失败、`19022` IP 白名单、`19024` 关键词不匹配）会翻译成弹窗里的中文提示，详细口径见 [troubleshooting.md](./troubleshooting.md)。
- **CSP**：`open.feishu.cn` 等来源必须在 `SITE_PWA.csp.connectShared` / `CONTACT_WEBHOOK_ORIGIN` 里登记，否则请求被页面 CSP 拦掉。

## 安全头与 CSP

- `src/lib/csp.ts` 是页面 CSP 的唯一实现，白名单单一来源是 `SITE_PWA.csp`（外加 Clarity 与留言 Webhook 两处来源）；`layout.tsx` 通过 `<meta http-equiv>` 下发，因为静态托管没有下响应头的通道。
- `frame-ancestors` / `sandbox` / `report-uri` 在 `meta` 形态会被浏览器忽略，所以不生成；`'unsafe-eval'` 只在开发构建里保留（`next dev` 的 HMR 需要），生产产物不含，因此浏览器实测「CSP 阻止 eval」的提示不应出现。
- `'unsafe-inline'` 去不掉：产物里有 Next 的 bootstrap 与站点首帧脚本，Pages 无法按请求生成 nonce，只能靠代码侧严格自控。
- 生产边缘的响应头（HSTS、`X-Content-Type-Options` 等）由 EdgeOne 规则下发，配置与命令见 [security-headers.md](./security-headers.md)。
