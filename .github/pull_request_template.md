## 改了什么

<!-- 一两句话说明动机与结果，不写实现细节 -->

## 影响面

- [ ] 部署配置（`.github/workflows/`、`next.config.ts`、Pages 静态导出）
- [ ] PWA / Service Worker / 视口（`src/scripts/`、`src/app/sw.ts`、`src/styles/`）
- [ ] 依赖版本（`package.json` / `bun.lock`）
- [ ] 仅文档、注释或仓库配置

## 怎么验的

<!-- 跑了哪些命令、在哪些设备上看了哪些状态；截图或录屏更好 -->

- [ ] `bun run type:check`
- [ ] `bun run lint`
- [ ] `bun run build`
- [ ] 涉及交互或视觉变化时，已检查键盘焦点、语义、对比度、减少动态效果和移动端视口

## 风险与回滚

<!-- 出问题怎么退：revert 这个 PR 够不够？有没有配置或数据需要一起回退？ -->
