/**
 * 解析不同 Chromium 版本和旧实验实现暴露的 WebMCP 上下文。
 *
 * 现行实现位于 document.modelContext；Firefox 早期原型曾使用
 * navigator.modelContext。没有可用上下文时返回 undefined，调用方保持静默降级。
 */
export function getWebMcpContext(): WebMcpModelContext | undefined {
  if (typeof document !== 'undefined' && document.modelContext) {
    return document.modelContext;
  }

  if (typeof navigator !== 'undefined' && navigator.modelContext) {
    return navigator.modelContext;
  }

  return undefined;
}
