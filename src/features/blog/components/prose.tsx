/**
 * 正文渲染容器。
 *
 * HTML 由构建期管线生成（tooling/blog/build-index.ts），来源是仓库内的 Markdown，
 * 不是用户输入，因此可以交给 dangerouslySetInnerHTML；若将来接入外部投稿，
 * 必须在这里加一次 sanitize。
 */
export function Prose({ html }: { html: string }) {
  return <div className="blog-prose" dangerouslySetInnerHTML={{ __html: html }} />;
}
