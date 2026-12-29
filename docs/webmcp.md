# WebMCP 页面工具使用说明

本站通过浏览器原生 WebMCP API，把少量页面能力注册给浏览器内置 Agent、桌面端 AI 助手或受支持的浏览器扩展。它不是独立 MCP Server，也不需要后端接口、API Key 或第三方音乐平台 Cookie；工具直接在当前页面的 JavaScript 运行时中执行。

> WebMCP 仍是实验性 API，浏览器版本、Flag、面板位置和工具调用协议可能变化。本站采用特性检测：不支持时不会注册工具，也不会影响普通浏览。

## 1. 开启与验证

### 浏览器要求

WebMCP 仍是实验性 API，不同浏览器的入口和支持范围不同。本站只做特性检测和旧入口兼容，不会为不支持的浏览器模拟 WebMCP 运行时。

| 浏览器 | 当前适配方式 |
| --- | --- |
| Chrome | Chrome 149+ 可通过 Chrome Origin Trial 或 `chrome://flags/#enable-webmcp-testing` 启用；生产 token 与 Edge 不通用。 |
| Edge | Edge 159+ 可通过 Edge Origin Trial 启用；本地可在 `edge://flags` 搜索 `webmcp`，启用 **WebMCP for testing** 后重启。 |
| Opera、Brave、Arc 等 Chromium 浏览器 | 通常可使用 Chromium 的 WebMCP 实现或浏览器自身的 Agent 能力，但 Origin Trial、Flag 和 Agent 集成可能不同，需要按具体版本验证。 |
| Firefox | 早期实验版本曾使用 `navigator.modelContext`；本站会在该入口存在时尝试注册。稳定版未开放前，不保证生产可用。 |
| Safari / WebKit | 目前没有可用的站点侧 WebMCP 生产实现；普通页面、音乐播放器和其他功能不受影响。 |

生产环境必须通过 HTTPS 访问；本地开发可使用 `localhost`。Chrome 本地开关为 `chrome://flags/#enable-webmcp-testing`，Edge 本地开关为 `edge://flags` 中的 **WebMCP for testing**。

### 生产环境 Origin Trial

Chrome 和 Edge 的 Origin Trial token 不通用，需要分别注册。注册时域名填写裸域 `https://zhang-wentao.tech`，并开启子域名匹配以覆盖 `www.zhang-wentao.tech`；不要填写路径、查询参数或末尾斜杠。

- Chrome 注册入口：<https://developer.chrome.google.cn/origintrials/#/register_trial/4163014905550602241>
- Edge 注册入口：<https://developer.microsoft.com/microsoft-edge/origin-trials/trials/0b76fe60-b266-458e-a285-04e375c0c31a>

本站在根布局中按 token 数组输出所有已配置的 Origin Trial meta：

```html
<meta http-equiv="origin-trial" content="EDGE_WEBMCP_ORIGIN_TRIAL_TOKEN">
<meta http-equiv="origin-trial" content="CHROME_WEBMCP_ORIGIN_TRIAL_TOKEN">
```

Chrome 与 Edge 使用相同的注入方式：token 默认直接写在 `src/config/site/webmcp.ts`：

- Edge：`EDGE_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE`
- Chrome：`CHROME_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE`

如需在不修改代码的情况下覆盖或追加 token，可使用以下构建变量：

- `NEXT_PUBLIC_WEBMCP_EDGE_ORIGIN_TRIAL_TOKEN`
- `NEXT_PUBLIC_WEBMCP_CHROME_ORIGIN_TRIAL_TOKEN`
- `NEXT_PUBLIC_WEBMCP_ORIGIN_TRIAL_TOKEN`（通用追加 token）

本地开发可写入 `.env.local`；GitHub Actions 构建时，`main.yml` 会从 `pages-build` 环境或仓库 Variables/Secrets 读取同名变量并注入。GitHub Variables/Secrets 只是可选覆盖入口，不是 Chrome token 的必需配置。变量修改后必须重新构建、发布并刷新 EdgeOne HTML 缓存。

Origin Trial token 是浏览器端公开令牌，不是服务端密钥；token 到期或轮换后，需要在对应浏览器的 Origin Trials 后台 Renew，并更新代码默认值、`.env.local` 或 GitHub 构建变量。Firefox 的旧 `navigator.modelContext` 入口不需要 Origin Trial，但它只代表实验实现，不能替代 Chrome/Edge 的正式试用配置。

### 查看已注册工具

1. 打开 `https://www.zhang-wentao.tech`。
2. 等待页面水合和音乐列表初始化。
3. 打开 DevTools，在 WebMCP / 页面工具面板中查看工具；不同 Chrome 版本的入口可能位于 Application、Console 或独立的 WebMCP 面板。
4. 也可以在 Console 执行：

```js
const context = document.modelContext ?? navigator.modelContext;

if (!context) {
  console.warn('当前浏览器未提供 WebMCP API');
} else {
  const tools = await context.getTools();
  console.table(
    tools.map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
    })),
  );
}
```

## 2. 给 AI 助手的自然语言用法

在支持 WebMCP 的浏览器 Agent、ChatGPT 桌面端内置浏览器或其他受支持的 AI 客户端中，可以直接说：

- “看看当前页面的标题和描述。”
- “搜索一下周杰伦的歌。”
- “播放《晴天》。”
- “切到下一首。”
- “暂停音乐。”
- “把音乐列表里的第二首歌播放出来。”

Agent 会读取工具描述和 JSON Schema，自行决定是否调用工具。涉及播放、跳转等页面状态变化时，浏览器或 Agent 可能要求用户确认；最终权限以浏览器和 Agent 的设置为准。

## 3. 工具列表

| 工具 | 类型 | 参数 | 行为 |
| --- | --- | --- | --- |
| `get_current_page` | 只读 | 无 | 返回当前页面 URL、路径、标题、语言、meta description 和主标题。 |
| `navigate_to_page` | 页面导航 | `path`：同源路径、锚点或同源绝对 URL | 在当前标签页跳转到指定同源地址；拒绝外部域名、`javascript:` 等非 HTTP(S) 协议。 |
| `search_music` | 只读 | `query`：可选关键词；`limit`：1–20，默认 5 | 按歌名、歌手、专辑或曲目 ID 搜索当前音乐快照。 |
| `control_music` | 播放控制 | `action`、`id`、`query`、`index` | 播放、暂停、切换上下首，或按 ID、关键词、列表下标选曲。 |

### `search_music` 示例

```json
{
  "query": "晴天",
  "limit": 5
}
```

返回内容只包含曲目元数据、来源、时长、是否有可播放音频、详情页和许可链接等，不包含第三方音乐平台的临时音频直链、Cookie 或凭证。

### `control_music` 示例

```json
{ "action": "play" }
```

```json
{ "action": "pause" }
```

```json
{ "action": "next" }
```

```json
{ "action": "previous" }
```

```json
{ "action": "select", "query": "晴天" }
```

```json
{ "action": "select", "id": "jamendo-xxxxxxxx" }
```

```json
{ "action": "select", "index": 0 }
```

选择的曲目没有可直接播放的音频、但存在官方详情页时，播放器会沿用原有兜底逻辑打开详情页；这不是自动提交表单或下载文件。

## 4. 在 Console 手动调用

可以绕过自然语言 Agent，直接验证工具执行结果：

```js
const tools = await document.modelContext.getTools();
const searchTool = tools.find((tool) => tool.name === 'search_music');

const result = await document.modelContext.executeTool(searchTool, {
  query: '晴天',
  limit: 3,
});

console.log(result);
```

部分 Chrome 版本的 `executeTool` 只接受 JSON 字符串。如果传入对象后出现 `Failed to parse input`，可改用：

```js
const result = await document.modelContext.executeTool(
  searchTool,
  JSON.stringify({ query: '晴天', limit: 3 }),
);
```

`executeTool` 的返回值通常是序列化后的 JSON 字符串，需要时再 `JSON.parse(result)`。

## 5. 安全边界

- 工具只注册在当前页面的文档上下文中，不暴露服务端密钥、第三方音乐平台 Cookie、刷新令牌、音频签名 URL 或用户私有数据。
- `navigate_to_page` 只允许与当前页面同源的 HTTP/HTTPS 地址，不能跳转到外部网站或危险协议。
- 所有工具参数都按不可信输入校验：限制查询长度、数量、下标范围和允许的动作枚举。
- 当前没有注册留言提交、打赏、删除、账号设置、表单发送等有副作用或涉及用户数据的操作。
- 音乐播放可能受到浏览器自动播放策略限制；首次播放通常需要用户在页面上有过点击或按键交互。
- 浏览器和 AI 客户端仍可能要求授权或确认。若浏览器提供站点级 WebMCP 权限开关，可随时关闭。

## 6. 常见问题

### `document.modelContext` 是 `undefined`

可能原因：

- 浏览器版本不支持或实验 Flag 未开启；
- 页面不是 HTTPS，且不是 `localhost`；
- 页面仍在加载，React 尚未完成水合和工具注册；
- 当前使用的是不支持 WebMCP 的浏览器、嵌入式 WebView 或跨域 iframe；
- Edge Origin Trial token 的域名、子域名、有效期或 meta 位置不正确。

普通访问不受影响；可先刷新页面并确认 Flag 已重启生效。生产环境可在 DevTools 的 Network/HTML 响应中确认 `<meta http-equiv="origin-trial">` 已出现在初始 `<head>`，并在 Edge Origin Trials 后台核对注册域名、子域名开关和到期时间。

### `search_music` 返回 `loading` 或 `error`

音乐快照由客户端异步加载。列表仍在加载时，工具会返回 `playlist-loading`；加载失败时返回 `playlist-error`。等列表加载完成或刷新页面后再调用。

### `control_music` 返回 `playlist-loading` / `playlist-empty`

播放器尚未准备好，或当前没有可用曲目。请先确认音乐胶囊已显示曲目，再执行控制。

### 调用播放后没有声音

这通常是浏览器自动播放策略导致，不是 WebMCP 注册失败。先在页面上点击一次播放按钮或任意位置，再让 Agent 调用播放工具。

### 工具列表里没有某个新功能

工具在 React 水合后注册。若刚新增工具，需要重新构建、部署并硬刷新页面；浏览器可能缓存旧的静态资源，可通过 DevTools 的 Disable cache 或清除站点缓存后重试。

## 7. 开发者扩展方式

工具定义位于：

- `src/features/webmcp/webmcp-page-tools.tsx`：工具 Schema、参数校验和注册逻辑。
- `src/features/music/music-control-bus.ts`：音乐播放器状态与命令总线。
- `src/features/music/music-player.tsx`：注册音乐命令处理器，并复用现有播放、切歌和兜底逻辑。
- `src/types/webmcp.d.ts`：当前使用的最小 WebMCP TypeScript 类型。

新增工具时建议：

1. 只暴露当前视图确实需要的能力，并在工具描述中说明使用时机。
2. 对所有参数做类型、长度、范围和枚举校验。
3. 只读工具设置 `annotations.readOnlyHint = true`；会改变页面状态的工具不要标成只读。
4. 涉及发送消息、支付、删除、账号变更等操作时，必须有明确用户确认和服务端权限校验；当前站点未注册这类工具。
5. 不把 Cookie、Token、签名 URL、用户隐私内容放进工具描述、返回值或日志。
6. 注册时传入 `AbortSignal`，组件卸载或路由切换时中止注册。
7. 用不支持 WebMCP 的浏览器验证页面无报错、普通功能不受影响。

## 8. 官方资料

- [Chrome for Developers：WebMCP](https://developer.chrome.com/docs/ai/webmcp)
- [Chrome for Developers：Imperative API](https://developer.chrome.com/docs/ai/webmcp/imperative-api)
- [Chrome for Developers：WebMCP API 更新](https://developer.chrome.com/docs/ai/webmcp/updates)
