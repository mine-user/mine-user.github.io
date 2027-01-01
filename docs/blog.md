# 博客模块

博客以 [hexo-theme-anzhiyu](https://github.com/anzhiyu-c/hexo-theme-anzhiyu) 为**设计规范与配置蓝本**，在 Next 静态导出里原生重写。仓库里没有 Hexo，也没有第二套构建产物。

## 数据流

```
content/blog/**/*.md
  → bun run blog:index（tooling/blog/build-index.ts）
    frontmatter 校验 → 标题锚点 → Shiki 高亮 → remark-rehype → HTML
  → src/generated/blog/{index,taxonomy,posts/*,registry.ts}（不入库）
  → next build（RSC 只读 JSON，浏览器拿不到 Markdown 依赖）
```

`blog:index` 已挂进 `build` / `dev` / `type:check`。内容有错（缺 `title`/`date`、slug 重复、日期非法）时**构建直接失败**，不会静默跳过——这是刻意的：博客是站点内容，缺一篇文章比构建失败更难发现。

## 写一篇

新建 `content/blog/<slug>.md`，文件名即 slug（可用 `abbrlink` 覆盖）：

```yaml
---
title: 标题
date: 2027-01-02 09:30:00
updated: 2027-01-02 09:30:00
description: 摘要（卡片、meta description、RSS 共用）
tags: [Next.js, 静态站点]
categories: [工程实践]
cover: /images/blog/xxx.webp   # 可选
sticky: 1                     # 可选，置顶权重
draft: true                   # 可选，草稿不进产物
---
```

约束：slug 只允许字母、数字与连字符；`date` 必须是可解析的日期。`draft: true` 的文章不生成页面，但会参与 slug 查重。

## 路由

| 路由 | 说明 |
| --- | --- |
| `/blog/` | 列表（置顶优先，其次按时间倒序） |
| `/blog/<slug>/` | 详情（TOC、版权、上下篇、相关推荐） |
| `/blog/categories/`、`/blog/categories/<name>/` | 分类 |
| `/blog/tags/`、`/blog/tags/<name>/` | 标签 |
| `/blog/archives/` | 按年归档 |
| `/blog/rss.xml` | RSS 2.0（构建期生成静态文件） |

## 与既有工程的关系

- **CSP**：没有引入任何第三方域名，`script-src 'self'` 不变。
- **PWA**：文章页不进预缓存（`sw.ts` 的 `keepPrecacheEntry` 只保留离线兜底页），避免清单随文章数膨胀；已访问的文章走运行时缓存。
- **sitemap**：`src/app/sitemap.ts` 读取 `index.json`，文章 lastmod 取 `updated`。
- **IndexNow / EdgeOne 刷新**：新路径继承既有「HTML 每次校验」规则；差异刷新需要把 `/blog/**` 纳入白名单（见 `docs/deployment.md`）。

## 已知取舍

- 不做评论：静态站没有服务端，主页已有的飞书 Webhook 留言是替代入口。
- 不做客户端搜索：索引与分词方案留到下一轮，先保证首屏体积。
- 不做亮色主题：站点是深色单主题，主题的 `display_mode` 不迁移。
- 正文用系统字体、标题用品牌字体：品牌字只有 700 一个字重，整段长文会偏重。
