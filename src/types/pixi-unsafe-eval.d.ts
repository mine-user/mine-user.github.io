declare module '@/vendor/pixi-unsafe-eval/index.mjs' {
  /** PixiJS ShaderSystem 的可替换签名（只取我们实际传入的静态类） */
  type ShaderSystemClass = {
    prototype: {
      systemCheck?: () => void;
      syncUniforms?: (...args: never[]) => void;
    };
  };

  /** 把 ShaderSystem 的 codegen uniform 同步换成 CSP 安全的查表实现 */
  export function install(options: { ShaderSystem: ShaderSystemClass }): void;
}
