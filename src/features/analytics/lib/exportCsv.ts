/**
 * CSV 导出。
 *
 * 为什么不在服务端生成：导出的是「当前看板正在看的那几列」，
 * 窗口、维度、排序全在前端已经算完了，让服务端重算一遍只会两边对不上。
 * 所以这里只做两件事：转义与触发下载，纯函数，可单测。
 */

export interface CsvColumn<T> {
  key: string;
  title: string;
  /** 值里可能有逗号/引号/换行，也可能是数字、时间戳 */
  get: (row: T) => string | number | null | undefined;
}

/**
 * RFC 4180 转义：含逗号、双引号、换行、或首尾空格的字段必须用双引号包住，
 * 内部双引号再双写。漏这一步，导出的表在 Excel 里会错列。
 */
function escapeCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n\r]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const header = columns.map((column) => escapeCell(column.title)).join(',');
  const body = rows.map((row) => columns.map((column) => escapeCell(column.get(row))).join(','));
  // 开头加 BOM：不加的话 Excel 打开中文表头就是乱码，这是导出场景里最常见的投诉
  return `\uFEFF${[header, ...body].join('\r\n')}`;
}

/** 文件名带时间戳，多次导出不会互相覆盖 */
export function csvFileName(prefix: string, range?: { from: string; to: string }): string {
  const stamp = (value?: string) => (value ? value.slice(0, 10) : new Date().toISOString().slice(0, 10));
  return range
    ? `${prefix}-${stamp(range.from)}_${stamp(range.to)}.csv`
    : `${prefix}-${stamp()}.csv`;
}

/** 浏览器侧下载。SSR / 静态导出时调用方需自行保证只在客户端调 */
export function downloadCsv(content: string, fileName: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  // 立即撤销会让 Safari 来不及读，延后一帧再清
  setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 0);
}
