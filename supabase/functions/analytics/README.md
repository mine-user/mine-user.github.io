# analytics（Supabase Edge Function）

统计服务的服务端：写入 + 聚合查询。数据库是 Supabase Postgres，建表与聚合函数在同仓库的
`supabase/migrations/20261225000000_analytics.sql`。

## 为什么不是「浏览器直插 PostgREST」

RLS 只回答「能不能插」，不回答「插的东西合不合法」。采集端在浏览器里，意味着 site_id、时间、
事件结构全在客户端手里：把这三样交给服务端校验，是这套统计能看的前提。所以写入只走本函数
（`service_role`，绕过 RLS），读取走 **Supabase Auth + RLS**（看板登录后直查表，只有管理员能看）。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/health` | 能力探测：`ok` / `persistence` / `db`，永远 200 + `no-store` |
| `POST` | `/collect` | 批量上报，单批 ≤ 25 条，成功 204 |
| `GET` | `/stats?from&to` | `pageviews` / `visitors` / `visits` / `bounces` / `bouncerate` |
| `GET` | `/pageviews?from&to&unit=hour\|day` | 时间序列 `[{ x, y }]` |
| `GET` | `/metrics?type&from&to&limit` | 维度拆解，`type` ∈ `path / referrer / browser / os / device / screen / language / country / event` |

路由只匹配**最后一段**路径：Supabase 默认域名的前缀是 `/functions/v1/analytics`，
以后换自定义域名时不用改代码。

## 部署

```bash
supabase link --project-ref <ref>
supabase db push                    # 建表 + 聚合函数 + RLS
supabase secrets set \
  ANALYTICS_SITE_ID=<migration 里 website 行的 id> \
  SUPABASE_URL=https://<ref>.supabase.co \
  SUPABASE_SERVICE_ROLE_KEY=<service_role key> \
  ANALYTICS_ORIGINS=https://www.zhang-wentao.tech,https://mine-user.github.io
supabase functions deploy analytics --no-verify-jwt
```

`--no-verify-jwt` 是必须的：`/collect` 由匿名访客调用，带不上 JWT。
`SUPABASE_URL` 与 `SUPABASE_SERVICE_ROLE_KEY` 在 Edge Function 里默认已注入，本地 `supabase functions serve` 时需显式给。

## 口径（读数据前必须知道）

- **时间是服务端时间**：客户端时间戳一律忽略，避免时钟错误制造未来点；
- **visitors = 去重 session**：不做跨天 UV 去重，与 Umami 的「访客」同口径；
- **跳出 = 只有一次页面浏览的会话**，不是「停留 0 秒」；
- **限流是实例内的**：多实例各自计数，只挡前端 bug 造成的循环上报，真防刷交给 CDN/WAF；
- **机器人靠 UA 正则过滤**：无 UA、含 `bot/crawl/spider/headless/curl/python-requests` 等特征直接丢弃；
- **数据保留 90 天**：迁移文件末尾给了 pg_cron 的清理语句，需要长期趋势就自己落日汇总表。
