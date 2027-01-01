---
title: 排版验收页：代码、表格、引用与清单长什么样
date: 2026-12-24 20:00:00
description: 一篇用来验收 Markdown 管道的样张：代码高亮、表格、引用、任务清单、脚注与分隔线。
tags:
  - 排版
  - Markdown
categories:
  - 笔记
---

这篇文章没有观点，只用来确认渲染结果符合预期。写文章时可以当模板删掉。

## 代码块

```ts
type Post = {
  slug: string;
  title: string;
  date: string;
  tags: string[];
};

export function byDate(posts: Post[]): Post[] {
  return [...posts].sort((a, b) => (a.date < b.date ? 1 : -1));
}
```

```bash
bun run blog:index && bun run --bun next build
```

## 表格

| 字段 | 类型 | 必填 | 用途 |
| --- | --- | --- | --- |
| `title` | string | 是 | 标题与卡片主文案 |
| `date` | ISO 日期 | 是 | 排序与归档 |
| `tags` | string[] | 否 | 标签页聚合 |
| `cover` | string | 否 | 卡片封面，缺省用渐变占位 |

## 引用

> 好的排版不是让文字变得好看，是让读者在扫读时少做一次判断。

## 清单

1. 先写结论，再写过程；
2. 段落之间留空行；
3. 列表只在「并列」或「步骤」时使用；
4. 强调只留给真正的关键句。

- [x] 代码高亮
- [x] 表格
- [x] 引用
- [ ] 数学公式

## 小结

管道跑通之后，剩下的就是把内容写进来。样张留在这里，方便下次改样式时对照。
