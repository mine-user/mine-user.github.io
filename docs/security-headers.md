# 安全响应头与压缩：Pages 能做什么、EdgeOne 才能做什么

站点是纯静态导出（`output: 'export'`）托管在 GitHub Pages，前面挂着腾讯云 EdgeOne
（站点 ID `zone-3z31tumpb505`，生产域名 `https://www.zhang-wentao.tech`）。
第三方面板（如 webanalyzer.dev）给出的 Security 分主要失分在这里：
**GitHub Pages 不支持自定义响应头**，所以 `HSTS`、`nosniff`、`X-Frame-Options`
这类头只能由边缘补，代码仓库里改不出来。

## 一、代码侧（仓库里能做的，已做）

| 项 | 位置 | 说明 |
| --- | --- | --- |
| CSP | `src/lib/csp.ts` + `layout.tsx` 的 `<meta http-equiv>` | 静态托管无法按请求生成 nonce，`'unsafe-inline'` 去不掉（Next 的 bootstrap 内联脚本）；`'unsafe-eval'` 只在开发构建保留，生产移除；已锁 `object-src 'none'`、`base-uri 'self'`、`form-action 'self'` |
| 点击劫持 | 同上 | `frame-ancestors` 在 meta 形态被浏览器忽略，改用边缘的 `X-Frame-Options`（见下） |
| 外链 | `links.tsx` / `footer.tsx` | 所有 `target="_blank"` 均为 `rel="noopener noreferrer"` |
| 漏洞报告入口 | `public/.well-known/security.txt` + `public/security.txt` | RFC 9116 格式，含 `Expires` / `Canonical`。GitHub Pages **不服务 `.well-known` 目录**（实测 404），所以根路径再放一份，边缘用回源重写让规范路径可用 |
| 源码泄露 | `next.config.ts` | `productionBrowserSourceMaps: false`、`poweredByHeader: false` |

## 二、边缘侧（EdgeOne，需要凭据）

`tooling/edgeone/apply-security.ts` 通过腾讯云 TC3 签名直接调 `teo` API，配套
`.github/workflows/edgeone-security.yml`（手动触发，凭据取仓库 Secrets
`TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY`）：

```bash
# 1. 先只读，确认当前配置与既有规则（不改任何东西）
gh workflow run edgeone-security.yml -f mode=read
# 2. 站点级：HSTS + 智能压缩（brotli 优先、gzip 兜底）
gh workflow run edgeone-security.yml -f mode=zone
# 3. 规则引擎：安全响应头（单独开关，出问题只回退这一条规则）
gh workflow run edgeone-security.yml -f mode=headers
# 4. 规则引擎：/.well-known/security.txt 回源改写到 /security.txt
gh workflow run edgeone-security.yml -f mode=securitytxt
# 5. 只读：把规则引擎的完整 JSON（条件 + 动作参数）打出来，改规则前先看真实形状
gh workflow run edgeone-security.yml -f mode=dump
# 6. 规则引擎：AI 与索引文本文件 1 天节点缓存（llms.txt / sitemap.xml 等）
gh workflow run edgeone-security.yml -f mode=cache
```

下发内容：

| 头 | 值 | 目的 |
| --- | --- | --- |
| `Strict-Transport-Security` | `max-age=31536000`（`IncludeSubDomains` 暂关） | 报告 top4 之一 |
| `X-Content-Type-Options` | `nosniff` | 阻止 MIME 嗅探 |
| `X-Frame-Options` | `DENY` | 静态托管下唯一可用的点击劫持防护 |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | 跨站只带 origin |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` | 站点不用这些能力 |
| `Cross-Origin-Opener-Policy` | `same-origin` | 隔离 opener |
| `Cross-Origin-Resource-Policy` | `same-origin` | 资源不被外站嵌入 |
| 智能压缩 | `brotli` + `gzip` | 报告 Performance 唯一失分项 |

改完用 `curl -sI https://www.zhang-wentao.tech/` 核对，再跑一次站点缓存刷新
（发布流程自带 `purge-edgeone`，也可 `gh workflow run` 手工触发）。

## 三、为什么不做（或不建议做）

- **`Access-Control-Allow-Origin: *`**：来自 GitHub Pages 源站默认值。站点全部资源都是
  公开静态文件，没有凭据型资源，保留这一条不构成越权；如果一定要去掉，只能靠边缘
  `del` 头，收益低于改坏缓存/资源加载的风险。
- **CSP nonce / hash**：静态导出没有每次请求的运行时，nonce 不可行；hash 需要把
  Next 每版产物里的内联脚本逐一算哈希（随构建变化），维护成本极高且一改就白屏，
  当前选择是「内联放行 + 代码侧不引入不可信内联」。
- **CAA / DNSSEC**：都在 DNS 侧，和本仓库无关；需要时在域名解析控制台加。
- **`require-trusted-types-for`**：站点自己不用 `innerHTML` 拼不可信内容，
  但 Next 运行时与第三方（Clarity）不保证兼容，加了会白屏。

## 四、CSP 与 PixiJS 的关系（别再把 `'unsafe-eval'` 加回来）

`src/lib/csp.ts` 在生产环境刻意不含 `'unsafe-eval'`。代价是 PixiJS 6 的
`ShaderSystem` 默认用 `new Function` 逐 shader 生成 uniform 同步函数，初始化时
`systemCheck()` 会直接抛 `Current environment does not allow unsafe-eval`，Live2D
形象随即降级成「虚拟形象暂未加载，请刷新重试」。

处理方式**不是**放开 CSP，而是换成查表实现：`src/vendor/pixi-unsafe-eval` 是
`@pixi/unsafe-eval@6.5.10` 的官方 dist 原样副本（与 `src/vendor/pixi` 版本对齐），
在 `src/features/avatar/avatar-core.tsx` 里于创建任何 Renderer 之前调用
`install({ ShaderSystem })`，把 `systemCheck` 变空操作、`syncUniforms` 换成按
`uniformData` 查表的同步函数。

排查口诀：头像只显示静态图时，先看控制台有没有 `unsafe-eval` 字样；有就检查这段
`install()` 是否还在 `Application` 之前执行。
