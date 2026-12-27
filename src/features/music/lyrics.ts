/**
 * 去掉 LRC 行内的 [..] 时间/元数据标签和增强歌词的 <..> 逐字标签。
 * 使用线性扫描而不是一次性正则删除，避免畸形或嵌套标签在替换后重新组合。
 */
export function stripLrcTags(line: string): string {
  let result = '';
  let cursor = 0;

  while (cursor < line.length) {
    const bracketOpen = line.indexOf('[', cursor);
    const angleOpen = line.indexOf('<', cursor);

    if (bracketOpen < 0 && angleOpen < 0) {
      result += line.slice(cursor);
      break;
    }

    const open =
      bracketOpen < 0
        ? angleOpen
        : angleOpen < 0
          ? bracketOpen
          : Math.min(bracketOpen, angleOpen);
    const closeCharacter = line[open] === '<' ? '>' : ']';
    const close = line.indexOf(closeCharacter, open + 1);

    if (close < 0) {
      result += line.slice(cursor, open + 1);
      cursor = open + 1;
      continue;
    }

    result += line.slice(cursor, open);
    cursor = close + 1;
  }

  return result;
}
