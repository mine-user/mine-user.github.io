/**
 * WebMCP Origin Trial 配置。
 *
 * Origin Trial token 是浏览器端公开令牌，不是服务端密钥；它只用于让已注册域名
 * 在试验期内启用 WebMCP。token 到期、轮换或增加浏览器时，可通过构建变量覆盖，
 * 也可以直接更新这里的默认值。
 *
 * Edge 与 Chrome 的 token 不通用；不同浏览器的 Origin Trial 需要分别申请。
 */
const EDGE_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE =
  process.env.NEXT_PUBLIC_WEBMCP_EDGE_ORIGIN_TRIAL_TOKEN?.trim() ||
  'A/LNSXH9uewvM0HhyK79TeTeaLVf+voRyWismgE5sVWFd5wVff9MWdIB8LyjZx+0ESnOVY+3yNcIiwUC69WIgO0AAAB4eyJvcmlnaW4iOiJodHRwczovL3poYW5nLXdlbnRhby50ZWNoOjQ0MyIsImZlYXR1cmUiOiJXZWJNQ1AiLCJleHBpcnkiOjE4MDI0NTAzNjQsImlzU3ViZG9tYWluIjp0cnVlLCJpc1RoaXJkUGFydHkiOnRydWV9';

const CHROME_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE =
  process.env.NEXT_PUBLIC_WEBMCP_CHROME_ORIGIN_TRIAL_TOKEN?.trim() || '';

const GENERIC_WEBMCP_ORIGIN_TRIAL_TOKEN =
  process.env.NEXT_PUBLIC_WEBMCP_ORIGIN_TRIAL_TOKEN?.trim() || '';

export const WEBMCP_ORIGIN_TRIAL_TOKENS = [
  EDGE_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE,
  CHROME_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE,
  GENERIC_WEBMCP_ORIGIN_TRIAL_TOKEN,
].filter((token, index, tokens): token is string =>
  Boolean(token) && tokens.indexOf(token) === index,
);

/** @deprecated 使用 WEBMCP_ORIGIN_TRIAL_TOKENS；保留旧导出名以兼容已有引用。 */
export const EDGE_WEBMCP_ORIGIN_TRIAL_TOKEN = EDGE_WEBMCP_ORIGIN_TRIAL_TOKEN_VALUE;
