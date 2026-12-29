# 贡献指南

感谢你对 `mine-user/mine-user.github.io` 的关注。这个仓库是个人站点的静态导出工程，所有线上内容、配置和发布流程都围绕 GitHub Pages、EdgeOne 和 GitHub Actions 展开。

## 开始之前

- 较大的功能、架构调整或可能影响线上发布的改动，建议先开 issue 讨论方向。
- 一个 PR 只做一件事：工作流、依赖升级、业务功能、文档修复应分开提交。
- 不要在 issue、PR、日志或文档中提交密钥、Cookie、私钥、完整凭证或签名音频地址。
- 安全漏洞不要公开提交，按 [SECURITY.md](./SECURITY.md) 私下报告。

## 本地开发

要求 Bun `1.4.5`。

```bash
bun install --frozen-lockfile
bun run dev
```

开发服务器启动前会执行本地音乐导入脚本。生成的 `public/music/` 文件通常不进入版本控制；Jamendo 快照等需要提交的源数据位于 `music-source/`。

常用检查：

```bash
bun run type:check
bun run lint
bun run build
```

如果本地 `node_modules/next` 是指向其他工作区的软链，构建可能在 Turbopack 解析阶段失败；这属于本地依赖环境问题，应先修复依赖安装或在独立 worktree 中验证。

## 分支与提交

- 从最新 `main` 创建功能分支，例如 `feat/xxx`、`fix/xxx`、`docs/xxx`、`ci/xxx`。
- 提交信息使用 Conventional Commits：`feat:`、`fix:`、`docs:`、`ci:`、`refactor:`、`perf:`、`chore:`。
- 发版工作流会生成带 `[skip ci]` 的版本提交；普通功能提交不要自行添加 `[skip ci]`。
- PR 描述应说明动机、影响面、验证命令、风险和回滚方式。

## 代码与静态部署约束

- 站点是纯静态导出，没有服务端运行时、API 路由、中间件或自定义响应头。
- 能在构建期生成的数据（如音乐快照、sitemap、robots、LLMs 文本）不要改成运行时服务。
- 浏览器端密钥、Webhook、Origin Trial token、Clarity Project ID 等都会进入公开产物，不能存放真正的秘密。
- 修改 `.github/workflows/` 后，需要具备 `workflow` scope 的 token 或 GitHub 连接器才能推送；普通本地 token 可能被拒绝。
- 新增第三方脚本、字体、图片或外部域名时，需要同步检查 CSP、隐私说明和构建产物。
- 修改浏览器支持基线时，同步更新 `package.json` 的 `browserslist`、`src/config/site/browser.ts` 和内联浏览器检测脚本。

## 文档与测试

- 改变配置、部署、工作流、用户可见行为时，同步更新 `README.md`、`docs/` 或 `music-source/README.md`。
- 新增可复用逻辑时，优先补充与现有测试风格一致的单元测试。
- 涉及交互、焦点、弹窗、表单、音乐控制或动画时，在 PR 中说明键盘、读屏、减少动态效果和移动端视口的验证情况。
- 仅文档变更也应通过 Markdown 链接、拼写和 `git diff --check` 检查。

## PR 评审

PR 合入 `main` 后会触发 Pages 部署、EdgeOne 刷新和自动发版。合并前请确认：

1. `type:check`、`lint`、`build` 或对应替代验证已通过。
2. 没有混入无关格式化、依赖锁变化或本地生成文件。
3. 环境变量、Secret、CSP、缓存刷新和回滚步骤已写清楚。
4. 若影响 SEO、抓取、音乐文件或 PWA 缓存，已说明需要刷新的 URL 或资源。
5. 若涉及无障碍，已按 [ACCESSIBILITY.md](./ACCESSIBILITY.md) 检查已知限制。

## 许可

提交代码即表示你同意以仓库当前的 [AGPL-3.0-only](./LICENSE) 许可发布。站点文字、图片和设计素材的许可见 [README.md](./README.md) 与 `licenses/`。
