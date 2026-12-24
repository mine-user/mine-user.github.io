/**
 * TypeScript 7 适配层（仅 tooling 用）。
 *
 * 仓库里 TypeScript 7 与 6 并存（见 package.json）：`typescript` 仍是 6.x，
 * 供 typescript-eslint 这类还要老 API 的工具用；TS7 以 `@typescript/native`
 * 别名安装，提供 `tsc`（快 8~12 倍）和这层新 API。
 *
 * TS7 的包里不再从入口导出编译器 API：
 * - 入口只剩 `version`；
 * - AST 类型、`SyntaxKind`、`is*` 守卫在 `<pkg>/ast`；
 * - 解析源码要经 `<pkg>/sync` 的 `API`（原生编译器，同步跨进程调用）。
 *
 * 本模块把 tooling 脚本用到的旧写法收敛成一层薄适配，脚本只改 import，
 * 解析与遍历的行为保持不变。
 */
import { type Node, NodeFlags, type SourceFile, ScriptKind, ScriptTarget, SyntaxKind } from '@typescript/native/ast';
import { API, type RetainedSourceFile } from '@typescript/native/sync';

export * from '@typescript/native/ast';
export { isStringLiteralLikeNode as isStringLiteralLike } from '@typescript/native/ast';

// 原生编译器进程随宿主进程退出而结束，这里保留 lease 只是为了别让远端 AST 被提前回收。
let api: API | undefined;
const leases: RetainedSourceFile[] = [];

const getApi = (): API => {
  api ??= new API();
  return api;
};

const isJSDocOnly = (node: Node): boolean => (node.flags & NodeFlags.JSDoc) !== 0
  || (node.kind >= SyntaxKind.FirstJSDocNode && node.kind <= SyntaxKind.LastJSDocNode);

/**
 * 解析一段源码文本，等价于 TS5 的
 * `ts.createSourceFile(fileName, text, ScriptTarget.Latest, true, scriptKind)`。
 * TS7 的 AST 节点始终带 `parent`，因此 setParentNodes 只保留形参位置。
 */
export const createSourceFile = (
  fileName: string,
  text: string,
  _target?: ScriptTarget,
  _setParentNodes?: boolean,
  scriptKind: ScriptKind = ScriptKind.TS,
): SourceFile => {
  const lease = getApi().createSourceFile(fileName, text, { scriptKind });
  leases.push(lease);
  return lease.sourceFile;
};

/**
 * 等价于 TS5 的 `ts.forEachChild(node, visitor)`。
 *
 * 差异点：TS7 解析 JS 文件时会把 JSDoc 里的类型注解真正挂到节点上，
 * 遍历时能走到 JSDoc 子树和 JSDoc 派生节点（注释里写的 import 类型引用
 * 会变成 ImportTypeNode）；TS5 在纯解析阶段不会。这里把这两类跳掉，
 * 保持「只看真实语法结构」的老行为。
 */
export const forEachChild = <T>(node: Node, visitor: (node: Node) => T): T | undefined => node.forEachChild(
  (child) => (isJSDocOnly(child) ? undefined : visitor(child)),
);
