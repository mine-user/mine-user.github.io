/**
 * Edge WebMCP Origin Trial 配置。
 *
 * Origin Trial token 是浏览器端公开令牌，不是服务端密钥；它只用于让已注册域名
 * 在试验期内启用 WebMCP。轮换时可通过 NEXT_PUBLIC_WEBMCP_EDGE_ORIGIN_TRIAL_TOKEN
 * 覆盖，避免修改代码。
 *
 * 该 token 与 Chrome WebMCP Origin Trial 不通用；Chrome 需要单独申请并配置。
 */
export const EDGE_WEBMCP_ORIGIN_TRIAL_TOKEN =
  process.env.NEXT_PUBLIC_WEBMCP_EDGE_ORIGIN_TRIAL_TOKEN?.trim() ||
  'A/LNSXH9uewvM0HhyK79TeTeaLVf+voRyWismgE5sVWFd5wVff9MWdIB8LyjZx+0ESnOVY+3yNcIiwUC69WIgO0AAAB4eyJvcmlnaW4iOiJodHRwczovL3poYW5nLXdlbnRhby50ZWNoOjQ0MyIsImZlYXR1cmUiOiJXZWJNQ1AiLCJleHBpcnkiOjE4MDI0NTAzNjQsImlzU3ViZG9tYWluIjp0cnVlLCJpc1RoaXJkUGFydHkiOnRydWV9';
