# Fastly 适配与自动刷新

> 状态：可选边缘链路。当前生产 DNS 仍指向腾讯云 EdgeOne，本文不包含切换 DNS、删除 EdgeOne 或停用火山 DCDN 的操作。Fastly 更适合作为海外加速、独立验证或备用边缘；中国大陆访问 GitHub Pages 源站的回源稳定性仍需 EdgeOne/国内源站方案解决。

## 1. 目标链路

```text
访客
  ├─ https://www.zhang-wentao.tech
  └─ https://zhang-wentao.tech
        → Fastly（可选）
        → HTTPS 443 回源 mine-user.github.io
```

Fastly 不承担 GitHub Pages 的托管职责，只做边缘缓存、TLS、HTTPS 跳转、刷新和可选的海外加速。GitHub Pages 仍是源站，`www.zhang-wentao.tech` 的自定义域名和 GitHub 证书配置继续保留。

如果只是先验证 Fastly，建议使用独立主机名（例如 `fastly.zhang-wentao.tech`）指向 Fastly，不立即修改 `www` 和 `@` 的生产 CNAME。确认缓存、回源、刷新和证书都稳定后，再由你明确确认是否切换生产 DNS。

## 2. Fastly 源站与 TLS

在 Fastly Service 的 Origins 中新增后端：

| 配置项 | 建议值 |
| --- | --- |
| Backend address | `mine-user.github.io` |
| Port | `443` |
| TLS | 开启 |
| TLS SNI hostname | `www.zhang-wentao.tech` |
| Certificate hostname | `www.zhang-wentao.tech` |
| Host header | 保留客户端原始 Host（`www.zhang-wentao.tech` 或 `zhang-wentao.tech`） |

不要把 Host 强制改成 `mine-user.github.io`：GitHub Pages 自定义域名会按 Host 路由到当前仓库；改成默认 `github.io` Host 后可能返回项目默认站点或 404。

裸域请求仍可由 GitHub Pages 返回 `301` 到 `www`，并保留 path、query。若要把裸域跳转移到 Fastly，应先在 Fastly 配置边缘 301，并验证 GitHub 回源不再产生重复跳转；不要同时保留两套互相覆盖的跳转规则。

## 3. DNS 与证书

- 验证阶段：为 Fastly 分配的测试域名或独立子域配置 CNAME。
- 生产切换阶段：把 `www` 和 `@` 改为 Fastly 控制台提供的 CNAME（通常是 `*.global.prod.fastly.net` 一类地址，以控制台实际值为准）。
- DNS 仍由火山引擎 TrafficRoute 管理，zone `295956` 必须保留。
- Fastly 托管证书和 GitHub 源站证书是两层证书：访客到 Fastly 使用 Fastly 证书，Fastly 到 GitHub 使用 GitHub 自定义域名证书。
- 切换后 GitHub Pages 后台可能显示 DNS 检查失败或 `Enforce HTTPS` 不可用，这是 CNAME 指向外部 CDN 的预期状态。

Fastly 的节点分布和计费套餐以 Fastly 控制台为准；它不能替代需要中国大陆 ICP 接入的国内 CDN 方案。

## 4. 缓存规则

Fastly 默认会参考源站 `Cache-Control`，无缓存指示的 200 响应也可能按默认 TTL 缓存。为了和 EdgeOne 已验证的策略保持一致，建议在 Fastly VCL 的 `vcl_fetch` 中按路径设置 `beresp.ttl`、`stale_while_revalidate` 和 `stale_if_error`。

> 下面是需要合并进 Fastly 生成 VCL 的核心片段，不是完整的可直接上传服务配置。Fastly 控制台的 Cache Settings / Content Rules 也可以实现等价规则；两种方式只选一种作为主要配置来源，避免控制台规则和 VCL 互相覆盖。

```vcl
sub vcl_fetch {
  # HTML 目录路由和显式 .html：节点缓存 30 分钟。
  # 浏览器侧仍保留 GitHub Pages 下发的 max-age=600，不在这里改写 Cache-Control。
  if (beresp.status == 200 && req.url.path ~ "^/.*(\.html|/)$") {
    set beresp.ttl = 30m;
    set beresp.stale_while_revalidate = 1h;
    set beresp.stale_if_error = 1h;
  }

  # Next.js 哈希静态资源：文件名变化后会生成新 URL，可长期缓存。
  if (req.url.path ~ "^/_next/static/") {
    set beresp.ttl = 365d;
    set beresp.stale_if_error = 30d;
  }

  # Next.js 图片优化接口：参数变化通常意味着资源变化，给中等 TTL。
  if (req.url.path ~ "^/_next/image") {
    set beresp.ttl = 7d;
    set beresp.stale_while_revalidate = 1h;
    set beresp.stale_if_error = 1d;
  }

  # 音乐快照 JSON/LRC：发布工作流会按变更文件主动刷新。
  if (req.url.path ~ "^/music/.*\.(json|lrc)$") {
    set beresp.ttl = 30m;
    set beresp.stale_while_revalidate = 1h;
    set beresp.stale_if_error = 1h;
  }

  # Service Worker、manifest、robots 等更新敏感文件不做节点长缓存。
  if (req.url.path ~ "^/(sw\.js|service-worker/|manifest\.webmanifest|robots\.txt)") {
    set beresp.ttl = 0s;
  }
}
```

规则优先级建议：

1. `/_next/static/` 等哈希资源使用最长 TTL；
2. HTML 使用 30 分钟节点 TTL，浏览器仍为 10 分钟；
3. 音乐快照使用 30 分钟 TTL，并依赖发布后的精准 URL purge；
4. Service Worker、manifest、robots 不延长缓存；
5. 非 2xx 响应不要因为上面的路径规则被强制缓存；Fastly 会按状态码和缓存策略处理。

`beresp.ttl` 控制 Fastly 节点缓存，不直接修改浏览器的 `Cache-Control`。如果需要单独控制浏览器缓存，应在 Next.js 响应头或 Fastly `vcl_deliver` 中处理，不能用 `beresp.ttl` 代替。

## 5. GitHub Pages 发布后自动刷新

现有 `.github/workflows/edgeone-purge.yml` 会在 Pages 部署成功后：

1. 下载本次 `github-pages` 产物；
2. 枚举所有 HTML；
3. 与上一版成功产物对比，找出变更的 `music/**` 文件；
4. 生成去重后的路径清单；
5. 分别提交 EdgeOne 刷新；
6. 若配置了 `FASTLY_API_TOKEN`，再调用 `tooling/purge-fastly.ts` 刷新 Fastly。

Fastly 刷新使用 URL purge：

```http
POST https://api.fastly.com/purge/<URL-encoded-full-url>
Fastly-Key: <FASTLY_API_TOKEN>
Accept: application/json
```

需要在 GitHub 仓库 Secrets 中配置：

- `FASTLY_API_TOKEN`（也兼容 `FASTLY_TOKEN`）：建议使用仅具备 purge 权限的 Fastly API Token。
- 可选变量 `FASTLY_SERVICE_ID`：当前按 URL purge 不需要；以后改用 Surrogate Key 批量刷新时再配置。

`GITHUB_TOKEN` 不能替代 Fastly Token：它只用于 GitHub API、Pages 产物下载和仓库操作，Fastly 不会接受它作为 purge 鉴权。Fastly 官方自动刷新教程同样使用 `Fastly-Key` API Token；当前没有可直接用 GitHub OIDC 换 Fastly purge 凭证的原生集成。

不建议为了“不存 Token”而开放 Fastly 边缘的匿名 `PURGE`。Fastly 默认允许通过边缘 `PURGE` 请求刷新 URL；如果服务没有配置 `Fastly-Purge-Requires-Auth`，任何能访问站点的人都可能触发刷新。GitHub Actions 的出口 IP 范围很大且会变化，也不适合作为静态 IP 白名单。若确实不想把长期 Token 放在 GitHub Secrets，需要另建一个受控的 OIDC/密钥交换服务，由该服务持有 Fastly Token 并接收 GitHub OIDC 校验后的刷新请求；这会新增服务端运行时，与当前纯 GitHub Pages 架构不一致。

未配置 Token 时，脚本会打印跳过信息并正常退出，因此工作流绿色不代表 Fastly 已真实刷新。配置后可手动触发 `Purge EdgeOne cache` 工作流，或等待下一次 Pages 部署后的 `workflow_run`。

本地手动验证：

```bash
FASTLY_API_TOKEN=... bun run tooling/purge-fastly.ts \
  --base "https://www.zhang-wentao.tech,https://zhang-wentao.tech" \
  --paths-file purge-paths.txt \
  --dry-run
```

去掉 `--dry-run` 才会真实提交。Soft purge 可加 `--soft`；默认是硬刷新，适合发布后的 HTML 和变更音乐文件。

## 6. 验证结果

切换或接入后建议检查：

```bash
curl -sS -D - -o /dev/null 'https://www.zhang-wentao.tech/' | grep -iE \
  '^HTTP/|^server:|x-served-by|x-cache|cache-control|age:'

curl -sS -D - -o /dev/null 'https://www.zhang-wentao.tech/_next/static/' | grep -iE \
  '^HTTP/|x-cache|cache-control|age:'
```

- 首次请求应为 `MISS`，第二次应为 `HIT`；
- 响应中应能看到 Fastly 的 `X-Served-By`、`X-Cache` 等头；
- HTML 浏览器缓存仍应是源站的 `max-age=600`，节点 TTL 由 Fastly VCL/控制台决定；
- 发布后工作流日志应出现每个 URL 的 Fastly purge ID，而不是“未配置 Token”；
- 若 Fastly 与 EdgeOne 同时存在，需要分别确认两层缓存都被刷新；只刷新其中一层时，另一层可能仍返回旧对象。

## 7. 回滚与边界

- 不删除 EdgeOne、火山 DCDN、TrafficRoute zone `295956` 或旧 purge 工作流。
- Fastly 验证失败时，把测试主机名或生产 CNAME 改回 EdgeOne 即可；GitHub Pages 源站和自定义域名不受影响。
- 如果未来要按标签批量刷新音乐资源，可在 Fastly VCL 中为 `music/**` 设置 `Surrogate-Key`，再使用 Surrogate Key purge；当前 URL 精准刷新已能覆盖发布清单。
- Fastly 不解决国内大陆节点不可用、ICP 备案或 GitHub Pages 国内回源不稳定的问题；这些仍需 EdgeOne 大陆能力、国内源站/静态托管或其他合规接入方案。
