# EdgeOne 迁移记录

> 状态：2026-12-28 已将 `www.zhang-wentao.tech` 与裸域 `zhang-wentao.tech` 的公共 DNS CNAME 切到腾讯云 EdgeOne；两个域名的免费证书、HTTP→HTTPS 301、`/_next/static/*` 节点/浏览器长缓存、HTML 文档 30 分钟节点缓存均已配置，EdgeOne 刷新自动化代码也已合入。仓库中的旧 DCDN 刷新工作流、脚本和回滚操作文档已移除；火山控制台中的 DCDN 资源是否停用或删除，仍需在控制台单独确认。

本文记录生产边缘从火山引擎 DCDN 迁移到腾讯云 EdgeOne 的实际配置、验证结果与收尾项。

## 1. 当前生产链路

```text
访客
  ├─ https://www.zhang-wentao.tech
  └─ https://zhang-wentao.tech
        → 腾讯云 EdgeOne（全球可用区，免费版）
        → HTTPS 443 回源 mine-user.github.io（GitHub Pages）
```

- EdgeOne 站点 ID：`zone-3z31tumpb505`
- 套餐：EdgeOne 免费版，标识 `edgeone-3z31m3cs0p5j`
- 接入方式：CNAME
- 加速区域：全球可用区。创建时中国大陆可用区曾显示不可选；域名备案状态、腾讯云备案同步、账号实名主体或域名可信度仍需在需要大陆节点时继续排查。GitHub Pages 作为源站时，通常不需要额外做腾讯云接入备案。
- GitHub Pages Custom domain 仍为 `www.zhang-wentao.tech`。

| EdgeOne 加速域名 | 源站 | 回源协议/端口 | 回源 Host | 边缘 CNAME | 证书 |
| --- | --- | --- | --- | --- | --- |
| `www.zhang-wentao.tech` | `mine-user.github.io` | HTTPS / 443 | `www.zhang-wentao.tech` | `www.zhang-wentao.tech.eo.dnse0.com` | 免费证书，已部署；控制台显示到期时间为 2027-03-26 |
| `zhang-wentao.tech` | `mine-user.github.io` | HTTPS / 443 | `zhang-wentao.tech` | `zhang-wentao.tech.eo.dnse0.com` | 免费证书，已部署 |

EdgeOne 添加域名时没有单独的 SNI 输入框；当前 HTTPS 回源按回源 Host 建立 TLS。迁移后的实际回源响应已能取得 GitHub Pages 内容，但如果后续需要严格核对 SNI、回源 Host 或回源重定向策略，应在 EdgeOne「源站配置」和回源日志中再确认一次。

## 2. DNS 变更

DNS 仍在火山引擎 TrafficRoute 管理，zone ID 为 `295956`。当前两条主站记录为：

| 主机记录 | 类型 | 当前记录值（EdgeOne） |
| --- | --- | --- |
| `www` | CNAME | `www.zhang-wentao.tech.eo.dnse0.com` |
| `@` | CNAME | `zhang-wentao.tech.eo.dnse0.com` |

两条记录的权重均保持为 1。DNS TTL 为 600 秒；公共递归 DNS 可能在切换后 10 分钟内仍返回旧缓存，不能仅凭本机 `Resolve-DnsName` 或浏览器缓存判断失败。

TrafficRoute 中还存在 `_github-pages-challenge-mine-user.zhang-wentao.tech`、`edgeonereclaim.zhang-wentao.tech`、`umami.zhang-wentao.tech` 等记录。本次只修改了 `www` 与 `@` 两条主站 CNAME，没有删除或改动其他子域记录。TrafficRoute 本身仍承担当前 EdgeOne CNAME 的解析，不能随 DCDN 加速域名一起删除。

## 3. 已验证行为

切换后通过公共 DNS 解析到 EdgeOne 目标 IP，并使用真实证书校验（未使用 `-k`）访问：

- `https://www.zhang-wentao.tech/`：TLS 校验通过，返回 GitHub Pages 页面。
- `https://zhang-wentao.tech/`：TLS 校验通过，GitHub 源站返回 `301` 到 `https://www.zhang-wentao.tech/`。
- 裸域带路径和 query 的请求，例如 `/posts/example?utm_source=test`，`Location` 保留路径与 query。
- EdgeOne 响应中可见 `EO-Cache-Status`、`EO-LOG-UUID` 等头，说明请求已经经过 EdgeOne。
- 随机 query 请求可能出现 `EO-Cache-Status: MISS`；是否忽略 query 作为缓存键，需要按 EdgeOne 缓存配置另行确认。

验证命令示例：

```bash
# 查 CNAME 传播
for d in www.zhang-wentao.tech zhang-wentao.tech; do
  echo "== $d =="
  curl -sS "https://1.1.1.1/dns-query?name=$d&type=CNAME" \
    -H 'accept: application/dns-json'
  echo
done

# 裸域跳转与路径/query 保留
curl -sS -D - -o /dev/null \
  'https://zhang-wentao.tech/posts/example?utm_source=test' \
  | grep -iE '^HTTP/|^location:|EO-Cache'

# www 证书链与响应头
curl -sS -D - -o /dev/null 'https://www.zhang-wentao.tech/' \
  | grep -iE '^HTTP/|server:|EO-Cache|cache-control|etag'
```

如果本机递归 DNS 仍有旧缓存，可以先用公共 DNS 查到 EdgeOne 目标 A 记录，再通过 `curl --resolve` 强制指定 EdgeOne 节点 IP 验证。不同 EdgeOne 节点的证书部署和回源连通可能有分钟级差异；个别节点短暂回源超时不代表全局 DNS 切换失败，应换多个节点和公共 DNS 复核。

## 4. 已完成的边缘配置

### 4.1 HTTP 到 HTTPS 强制跳转

EdgeOne「站点加速 → HTTPS → 强制 HTTPS」已开启，跳转方式为 **301**，作用于当前站点下已启用代理加速的域名。

实际验证（通过公共 DNS 取得 EdgeOne A 记录后 `curl --resolve`）：

- `http://zhang-wentao.tech/` 返回 EdgeOne 的 `301`，`Location` 为 `https://zhang-wentao.tech/`；
- `https://zhang-wentao.tech/` 再由 GitHub Pages 源站返回 `301` 到 `https://www.zhang-wentao.tech/`；
- `http://www.zhang-wentao.tech/` 同样由 EdgeOne 升级到 HTTPS。

HTTP→HTTPS 与裸域→www 是两段独立跳转：前者只改协议，后者由 GitHub Pages 保留 path、query 和 hash。不要把两者合并成一条 EdgeOne 规则，否则可能覆盖 GitHub 已验证的裸域归一化行为。

### 4.2 `/_next/static/` 长缓存

EdgeOne 规则引擎中已发布规则 **Next.js 哈希静态资源长缓存**：

- 匹配类型：URL Path，运算符「等于」，值为 `/_next/static/*`；
- 节点缓存 TTL：自定义时间 **365 天**，并开启「强制缓存」；
- 浏览器缓存 TTL：自定义时间 **365 天**；
- 规则不匹配 HTML、`sw.js`、`robots.txt` 或其他根路径文件。

`/_next/static/` 下的文件名包含内容哈希，新版本会生成新 URL，因此长 TTL 不会让旧 HTML 持续引用失效资源。HTML、Service Worker 脚本和 `robots.txt` 仍保持较短缓存或由源站/Service Worker 策略控制，避免发布后客户端长期停在旧版本。

验证时，新请求的 JS 资源返回 `Cache-Control: max-age=31536000`；重复请求可观察到 `EO-Cache-Status: HIT`。若某个历史缓存对象仍显示旧的 `max-age=600`，可对该 URL 执行一次 EdgeOne 刷新，或等待旧节点对象自然过期；新生成的哈希资源会直接使用新规则。

### 4.3 HTML 文档 30 分钟节点缓存

首次访问慢的主要原因是 EdgeOne 冷缓存时需要回源 GitHub Pages，而国内直连 GitHub Pages 不稳定；节点命中后首页 TTFB 可降到约 0.15 秒。为减少重复回源，EdgeOne 规则引擎中已启用规则 **HTML 文档 30 分钟节点缓存**：

- 匹配类型：URL Path；
- 运算符：正则匹配；
- 正则：`^/.*(\.html|/)$`；
- 节点缓存 TTL：自定义时间 **30 分钟**；
- 强制缓存：开启；
- 浏览器缓存 TTL：未单独修改，仍遵循 GitHub Pages 源站的 `Cache-Control: max-age=600`。

该正则覆盖根路径、以 `/` 结尾的目录路由和显式 `.html` 文档，不匹配 `/_next/static/*` 下的哈希资源，也不匹配 `.json`、`.lrc`、封面等非 HTML 文件。目录路由最终由 GitHub Pages 返回 HTML；EdgeOne 仍按自身状态码缓存策略处理非 2xx 响应。

浏览器侧保留 10 分钟源站缓存，是为了在发布后避免 HTML 被浏览器延长到 30 分钟；EdgeOne 节点 TTL 与浏览器 TTL 是两层策略。发布工作流会枚举本次部署的 HTML 并主动刷新 www 与裸域，因此正常发布不需要等待 30 分钟。修改这条规则后，已经存在的旧节点对象可能仍按原 TTL 过期；若需要立即让所有节点应用新策略，应对 HTML URL 执行一次刷新。

2026-12-28 从 Windows 本机验证：首次首页请求为 `EO-Cache-Status: MISS`、`Age: 0`，随后请求为 `EO-Cache-Status: HIT`、`Age: 3`，响应头仍为 `Cache-Control: max-age=600`。该结果确认请求已命中 EdgeOne 且浏览器缓存策略未被改写；EdgeOne 响应头不直接暴露节点 TTL，精确过期时间以控制台规则配置和 EdgeOne 缓存日志为准。

### 4.3.1 AI 与索引文本文件 1 天节点缓存

Lighthouse（Agentic Browsing）曾报 `llms.txt 提取失败：Timed out fetching resource`。文件本身没问题（Markdown、首行 H1、有摘要与分节链接），是**取不到**：`/llms.txt`、`/llms-full.txt`、`/robots.txt`、`/sitemap.xml`、`/indexnow-key.txt` 不在任何缓存规则的覆盖范围内，节点缓存只能跟源站 GitHub Pages 的 `Cache-Control: max-age=600` 走。冷缓存回源要跨洋，2026-12-31 实测 TTFB：`/llms.txt` 7.5 秒、`/llms-full.txt` 10.8 秒、`/sitemap.xml` 11.1 秒，审计侧直接超时。

规则 **AI 与索引文本文件边缘缓存（1 天）**（`rule-3za77w4f0wbs`，优先级 1）：

- 匹配类型：URL Path；
- 运算符：`in`，值 `/llms.txt`、`/llms-full.txt`、`/robots.txt`、`/sitemap.xml`、`/indexnow-key.txt`；
- 节点缓存 TTL：自定义时间 **1 天**（`CacheTime: 86400`），强制缓存开启（`IgnoreCacheControl: on`，无视源站 10 分钟）；
- 浏览器缓存 TTL：未改写，仍回源站 `max-age=600`。

两点坑：

1. 条件表达式不能用 `matches` 写正则。`^/(llms\.txt|...)$` 会被接口拒成
   `FailedOperation.ConfigConditionValueEmptyError`——这条接口对条件值里的反斜杠有额外一层处理，`\.` 转义过不去。用 `in` 枚举字面路径最稳。
2. `in` 的多值必须**逗号**分隔；空格分隔（`in ['a' 'b']`）会报语法错误。

不会被读到旧内容：发布流程的 purge 已经把上面这些文件纳入差异刷新（#145），每次发布都会清掉对应 URL。规则由 `gh workflow run edgeone-security.yml -f mode=cache` 下发，同名的规则已存在时脚本会跳过，不会重复创建。

### 4.4 EdgeOne 刷新工作流

EdgeOne 刷新自动化已通过 PR #89 合入：

- `tooling/purge-edgeone.ts` 调用 EdgeOne `CreatePurgeTask`，使用 `purge_url` 类型和 TC3-HMAC-SHA256 签名；
- `.github/workflows/edgeone-purge.yml` 在 Pages 部署成功后下载本次 HTML 产物，枚举 HTML 路径；同时下载上一版成功部署的 Pages 产物，通过 `git diff --no-index --name-status` 找出本次发生变化的 `music/**` 文件（包括 `jamendo-playlist.json`、`lyrics.json`、按歌曲的 `.lrc`、封面和其他音乐静态资源），并对 www 与裸域分别提交完整 URL；
- 若上一版产物不可下载或解压，工作流会回退刷新当前 `music/` 下的 JSON/LRC 文件；
- 工作流也支持 `workflow_dispatch` 手动触发。

合并后仍需在仓库 Secrets 中配置：

- `TENCENT_SECRET_ID`（也兼容 `TENCENTCLOUD_SECRETID`）；
- `TENCENT_SECRET_KEY`（也兼容 `TENCENTCLOUD_SECRETKEY`）。

可选配置 `EDGEONE_ZONE_ID` Actions Variable；脚本默认使用当前站点 ID。建议使用仅具备 EdgeOne 缓存刷新权限的子账号密钥。未配置密钥时脚本会打印跳过信息并正常退出，因此工作流绿色不代表已真实提交刷新任务。

2026-12-27 已配置 `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY`，并由部署后的 run `52137717927` 真实提交刷新任务 `3z4j64l7z7nn`：18 个 URL、0 个失败。后续若工作流日志只出现“未配置”，仍需检查仓库 Secret；若出现 `CreatePurgeTask` 报错，以 EdgeOne 控制台任务记录和接口错误码为准。

## 5. GitHub 证书与旧域名

GitHub Pages 自动证书只能用于 GitHub 自身的 Pages 服务，不能导出私钥安装到 EdgeOne。EdgeOne 访客侧证书由 EdgeOne 免费证书或用户上传的自有证书承担；GitHub 证书只用于 EdgeOne 到 GitHub 的回源 TLS。

由于 `www` 的公共 DNS 已指向 EdgeOne，GitHub Pages 后台仍可能显示 DNS 检查中或检查失败，`Enforce HTTPS` 也可能不可用。这是 CNAME 指向边缘网络的预期状态，不影响 EdgeOne 证书和 HTTPS 访问。只有需要临时恢复 GitHub 自动签发/强制 HTTPS 时，才把 DNS 切回 GitHub；验证后应恢复 EdgeOne CNAME。

`mine-user.github.io` 的 DNS 由 GitHub 控制，不能迁入 EdgeOne。GitHub/Fastly 边缘可能仍缓存旧的 HTTP、裸域或旧 query 跳转；EdgeOne 刷新不能清理这层缓存。首帧脚本只能在 HTML 到达浏览器后做客户端导航兜底，不能拦截边缘 301。

## 6. 火山资源清理状态

仓库已移除旧 DCDN 刷新工作流、脚本、Secrets 说明和回滚操作步骤。TrafficRoute DNS 区域仍需保留，因为当前 EdgeOne CNAME 由该区域托管。

火山控制台中的 DCDN 加速域名、源站、证书、缓存规则、账单和欠费状态未在本次仓库清理中删除；正式停用、删除域名或处理账单前，需要在火山控制台逐项确认。
