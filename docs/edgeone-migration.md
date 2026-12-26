# EdgeOne 迁移记录

> 状态：2026-12-26 已将 `www.zhang-wentao.tech` 与裸域 `zhang-wentao.tech` 的公共 DNS CNAME 切到腾讯云 EdgeOne；两个域名的免费证书均已部署。火山引擎 DCDN 域名、回源配置和旧 CNAME 暂保留，作为观察期内的回滚路径。

本文记录生产边缘从火山引擎 DCDN 迁移到腾讯云 EdgeOne 的实际配置、验证结果与尚未完成的收尾项。旧文档中的 DCDN 配置仍可作为回滚参考；在火山侧正式停用或删除前，不把它们描述成已废弃的历史方案。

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

## 2. DNS 变更与回滚值

DNS 仍在火山引擎 TrafficRoute 管理，zone ID 为 `295956`。修改前的两条记录如下：

| 主机记录 | 类型 | 旧记录值（DCDN 回滚值） | 新记录值（EdgeOne） |
| --- | --- | --- | --- |
| `www` | CNAME | `www.zhang-wentao.tech.c.vedcdnlb.com` | `www.zhang-wentao.tech.eo.dnse0.com` |
| `@` | CNAME | `zhang-wentao.tech.c.vedcdnlb.com` | `zhang-wentao.tech.eo.dnse0.com` |

两条记录的权重均保持为 1。DNS TTL 为 600 秒；公共递归 DNS 可能在切换后 10 分钟内仍返回旧 CNAME，不能仅凭本机 `Resolve-DnsName` 或浏览器缓存判断失败。

回滚时把上述两条 CNAME 改回旧值即可。火山 DCDN 域名、源站、证书和缓存规则在观察期内不要删除；是否停用火山服务、处理欠费或删除域名，需要单独确认。

TrafficRoute 中还存在 `_github-pages-challenge-mine-user.zhang-wentao.tech`、`edgeonereclaim.zhang-wentao.tech`、`umami.zhang-wentao.tech` 等记录。本次只修改了 `www` 与 `@` 两条主站 CNAME，没有删除或改动其他子域记录。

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

## 4. 尚未补齐的配置

### 4.1 HTTP 到 HTTPS 强制跳转

当前 `http://www.zhang-wentao.tech/` 仍可能直接返回 GitHub Pages 的 `200`，没有在 EdgeOne 边缘强制跳转到 HTTPS。这与迁移前 GitHub Pages/DCDN 的部分行为一致，但如果产品上要求所有 HTTP 访问都升级到 HTTPS，需要在 EdgeOne 规则引擎或 HTTPS 配置中显式增加跳转规则，并分别覆盖 `www` 与裸域。

不要把 HTTP→HTTPS 规则和裸域→www 规则混成一条：前者只改协议，后者还要保留 path、query、hash 并决定跳转状态码。

### 4.2 `/_next/static/` 边缘长缓存

迁移前火山 DCDN 有一条路径规则：目录 `/_next/static/` 强制边缘缓存 365 天；HTML、`sw.js`、`robots.txt` 不配置长边缘缓存。

EdgeOne 当前站点加速页显示的是默认缓存策略，尚未确认/配置等价的 `/_next/static/` 路径规则。现有浏览器侧仍有 Service Worker 的 `CacheFirst`，但边缘节点缓存时间会跟随 GitHub Pages 下发的 `Cache-Control: max-age=600`，与旧 DCDN 的 365 天边缘 TTL 不同。

后续应在 EdgeOne 规则引擎中按路径配置：

- 匹配：URL Path 前缀 `/_next/static/`；
- 动作：节点缓存 TTL 设为 365 天；
- 不把 HTML、`sw.js`、`robots.txt` 纳入长 TTL；
- 配置后用带随机 query 的请求和响应头确认边缘命中，而不是只看控制台保存成功。

### 4.3 EdgeOne 刷新工作流

`.github/workflows/dcdn-purge.yml` 目前调用火山 DCDN 刷新接口。DNS 切到 EdgeOne 后，该工作流刷新的是旧 DCDN 域名，不会清理 EdgeOne 缓存。

在 EdgeOne 缓存规则或发布流程稳定前：

- 发布后如需立即刷新，使用 EdgeOne 控制台「缓存刷新」；
- 若要自动化，需要另建 EdgeOne 刷新工作流并配置对应 API 密钥；
- 不要把旧 DCDN 工作流的绿色运行结果当成 EdgeOne 已刷新。

## 5. GitHub 证书与旧域名

GitHub Pages 自动证书只能用于 GitHub 自身的 Pages 服务，不能导出私钥安装到 EdgeOne。EdgeOne 访客侧证书由 EdgeOne 免费证书或用户上传的自有证书承担；GitHub 证书只用于 EdgeOne 到 GitHub 的回源 TLS。

由于 `www` 的公共 DNS 已指向 EdgeOne，GitHub Pages 后台仍可能显示 DNS 检查中或检查失败，`Enforce HTTPS` 也可能不可用。这是 CNAME 指向边缘网络的预期状态，不影响 EdgeOne 证书和 HTTPS 访问。只有需要临时恢复 GitHub 自动签发/强制 HTTPS 时，才把 DNS 切回 GitHub；验证后应恢复 EdgeOne CNAME。

`mine-user.github.io` 的 DNS 由 GitHub 控制，不能迁入 EdgeOne。GitHub/Fastly 边缘可能仍缓存旧的 HTTP、裸域或旧 query 跳转；EdgeOne 或火山 DCDN 刷新都不能清理这层缓存。首帧脚本只能在 HTML 到达浏览器后做客户端导航兜底，不能拦截边缘 301。

## 6. 观察期与停用火山的条件

建议至少观察一个完整发布周期，并确认以下项目后再考虑停用火山 DCDN：

1. 公共 DNS 全部收敛到 EdgeOne，旧 CNAME 仅在回滚时使用；
2. `www` 与裸域证书在主要节点稳定部署，无持续 TLS 握手失败；
3. 裸域 301、path/query/hash 保留、子路径和随机 query 行为符合预期；
4. `/_next/static/`、HTML、Service Worker 和发布后缓存失效策略已在 EdgeOne 侧确认；
5. 发布刷新流程已切换到 EdgeOne，或明确接受手动刷新；
6. 旧 GitHub 域名的最终跳转链路无循环；
7. 火山侧欠费、账单、域名删除和 DCDN 停用已单独确认。

在这些条件满足前，保留火山 DCDN 域名、源站配置和旧 CNAME 记录值，作为快速回滚路径。
