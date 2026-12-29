/**
 * WebMCP 仍处于实验阶段。这里只声明当前站点使用的最小接口；
 * 若后续安装官方 `webmcp-types`，可删除本文件并改为在 tsconfig.types 中引入。
 */
declare global {
  interface WebMcpInputSchema {
    type?: 'object' | 'array' | 'string' | 'number' | 'boolean';
    properties?: Record<string, WebMcpInputSchema>;
    items?: WebMcpInputSchema;
    required?: readonly string[];
    enum?: readonly unknown[];
    minimum?: number;
    maximum?: number;
    description?: string;
    default?: unknown;
  }

  interface WebMcpToolAnnotations {
    readOnlyHint?: boolean;
    untrustedContentHint?: boolean;
    consequentialHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  }

  interface WebMcpTool {
    name: string;
    title?: string;
    description: string;
    inputSchema?: WebMcpInputSchema;
    outputSchema?: WebMcpInputSchema;
    annotations?: WebMcpToolAnnotations;
    execute: (input: unknown, context?: unknown) => unknown | Promise<unknown>;
  }

  interface WebMcpRegisterOptions {
    signal?: AbortSignal;
    exposedTo?: string[];
  }

  interface WebMcpModelContext {
    registerTool: (
      tool: WebMcpTool,
      options?: WebMcpRegisterOptions,
    ) => Promise<unknown> | unknown;
    getTools?: (options?: { fromOrigins?: string[] }) => Promise<unknown[]> | unknown[];
    waitForToolsUntil?: (readyPromise: Promise<unknown>) => void;
  }

  interface Document {
    modelContext?: WebMcpModelContext;
  }

  interface Navigator {
    /** Firefox 早期 WebMCP 原型使用的旧入口。 */
    modelContext?: WebMcpModelContext;
  }
}

export {};
