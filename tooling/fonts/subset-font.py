#!/usr/bin/env python3
"""抖音美好体（Douyin Sans）子集切分：把一份 790 KB 的 woff2 拆成「站点文案」+「其余字形」两片。

为什么拆：
  首屏关键路径里最大的资源就是这个字体（传输 792 KB，原来 CSS 注释里自己写着「未做子集删减」）。
  站点文案只用到几百个字，却每次首屏都要把整份字体下完。按 unicode-range 拆两片后，
  浏览器只下载与当前页面文字相交的那一片：
    - 文案片：src/ 源码里出现过的字符，首屏必下；
    - 其余片：剩下全部字形，只有页面真出现生僻字或用户数据（曲库歌名、访客留言）时才按需拉取。
  两片加起来比原字体略大（拆分会重复一部分表），但首屏从 792 KB 降到文案片大小。

产物（相对仓库根）：
  src/assets/fonts/douyin-sans-copy.woff2   文案片
  src/assets/fonts/douyin-sans-rest.woff2   其余片
  src/styles/index.css                     两条 @font-face 的 unicode-range（--update-css 时改写）

字符来源：
  1) 默认扫描 `src/` 下的源码与 JSON（先剔掉注释，注释里的字不渲染，不该占首屏）；
  2) 本地曲库的**元数据**（`public/music/*.json` 与 `music-source/*/*.json` 的歌名 / 歌手）：
     曲名显示在首屏的音乐胶囊里，属于「用户数据」，但它是随仓库发布的固定集合，不是运行时
     才出现的随机文本。漏掉它就会为了两个字（例如「晨光」）触发其余片 —— 实测首访多下
     728 KB，比整站 JS 还多。歌词（.lrc）不进文案片：它只在用户点开时才渲染。
  3) 常用标点、数字、空白与「〇一二三四五六七八九十」。

改了文案或曲库后重跑本脚本即可（`--update-css` 连 CSS 的 unicode-range 一起改）。

用法：
  pip install "fonttools==4.69.1" brotli
  python tooling/fonts/subset-font.py                 # 只生成 woff2
  python tooling/fonts/subset-font.py --update-css    # 生成 woff2 并改写 CSS
  python tooling/fonts/subset-font.py --extra-text 某文件.txt   # 追加字符来源（不剔注释）

注意：
  - 源字体是仓库里的官方 TTF（src/assets/fonts/douyin-sans.ttf）。TTF 继续保留：
    browser-unsupported.html 那条 Route Handler 直接引用它，现代浏览器只走 woff2。
  - 注释必须剔：否则脚本写进 index.css 的说明文字会反过来被扫进字符集，每跑一次 CSS 就变一次。
  - fontTools 4.69.x 解析这份字体的 GSUB 表会抛 struct.error，脚本用 lazy 加载把 GSUB
    摘掉再做子集（只影响排版特性，不影响正文字形）。
  - 工具版本固定 4.69.1：子集产物是二进制，版本不同字节就不同，diff 会无谓变大。
  - unicode-range 一律按「生成出来的字体 cmap」写。范围声明了但字形不在文件里，浏览器
    会画 .notdef 方块，不会回退到系统字体。
  - 空白必须留在文案片：否则 U+20 落进其余片，任何带空格的文字都会触发其余片下载。
"""

from __future__ import annotations

import argparse
import glob
import io
import os
import re
import shutil
import string
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))

SRC_DIR = os.path.join(REPO, "src")
PUBLIC_DIR = os.path.join(REPO, "public")
MUSIC_SOURCE_DIR = os.path.join(REPO, "music-source")
# 首屏会显示、但不是站点文案的「用户数据」元数据（歌名 / 歌手）。歌词不进，理由见文档字符串。
FIRST_SCREEN_DATA_GLOBS = (
    os.path.join(PUBLIC_DIR, "music", "*.json"),
    os.path.join(MUSIC_SOURCE_DIR, "*", "*.json"),
)
FONT_DIR = os.path.join(REPO, "src", "assets", "fonts")
SRC_TTF = os.path.join(FONT_DIR, "douyin-sans.ttf")
COPY_WOFF2 = os.path.join(FONT_DIR, "douyin-sans-copy.woff2")
REST_WOFF2 = os.path.join(FONT_DIR, "douyin-sans-rest.woff2")
CSS = os.path.join(REPO, "src", "styles", "index.css")

CSS_START = "/* 抖音美好体："
CSS_END = "/* 视口高度基准"

CODE_EXT = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"}
TEXT_EXT = CODE_EXT | {".json", ".css", ".md", ".mdx", ".html", ".txt"}

# 界面里会出现、但源码里未必写死的字符：数字、标点、空白、中文数字位
EXTRA = (
    string.printable
    + "０１２３４５６７８９"
    + "：；，。！？、·—…“”‘’《》【】「」『』（）￥$%#@&*_+=|\\<>~^`"
    + "〇一二三四五六七八九十百千万"
    + " \t\n\r\u00a0\u3000"
)

BLOCK_COMMENT = re.compile(r"/\*.*?\*/", re.S)
LINE_COMMENT = re.compile(r"//[^\n]*")


def strip_comments(text: str, ext: str) -> str:
    """去掉注释：注释里的字不渲染，不应进入首屏文案片。

    只对代码/样式文件做，且是启发式（会把字符串里的 // 一并切掉，但 URL 全是 ASCII，已在 EXTRA 里）。
    """
    if ext not in CODE_EXT and ext != ".css":
        return text
    text = BLOCK_COMMENT.sub(" ", text)
    if ext in CODE_EXT:
        text = LINE_COMMENT.sub(" ", text)
    return text


def strip_gsub(ttf: str) -> str:
    """拷一份去掉 GSUB 的 TTF 到临时目录（fontTools 解析原表的 GSUB 会崩）。"""
    from fontTools.ttLib import TTFont

    out = os.path.join(tempfile.mkdtemp(prefix="douyin-"), "douyin-sans.nogsub.ttf")
    font = TTFont(ttf, lazy=True)
    del font.reader.tables["GSUB"]
    font.save(out)
    font.close()
    return out


def run_subset(src: str, chars_file: str, out: str) -> None:
    cmd = [
        sys.executable, "-m", "fontTools.subset", src,
        "--text-file=" + chars_file,
        "--flavor=woff2",
        "--no-hinting",
        "--output-file=" + out,
    ]
    done = subprocess.run(cmd, capture_output=True, text=True)
    if done.returncode != 0:
        sys.stderr.write(done.stdout + done.stderr)
        raise SystemExit("fontTools.subset 失败")


def cmap(src: str) -> set[int]:
    from fontTools.ttLib import TTFont

    font = TTFont(src, lazy=True)
    codes: set[int] = set()
    for table in font["cmap"].tables:
        codes.update(table.cmap.keys())
    font.close()
    return codes


def collect_chars(extra_files: list[str]) -> set[str]:
    chars: set[str] = set(EXTRA)
    for root, _dirs, files in os.walk(SRC_DIR):
        for name in files:
            ext = os.path.splitext(name)[1].lower()
            if ext not in TEXT_EXT:
                continue
            path = os.path.join(root, name)
            try:
                with io.open(path, encoding="utf-8") as fh:
                    chars |= set(strip_comments(fh.read(), ext))
            except (UnicodeDecodeError, OSError):
                continue
    for pattern in FIRST_SCREEN_DATA_GLOBS:
        for path in sorted(glob.glob(pattern)):
            try:
                with io.open(path, encoding="utf-8") as fh:
                    chars |= set(fh.read())
            except (UnicodeDecodeError, OSError):
                continue
    for path in extra_files:
        with io.open(path, encoding="utf-8") as fh:
            chars |= set(fh.read())
    return chars


def to_ranges(codes: set[int]) -> str:
    """把码位集合压成 unicode-range 写法，例如 U+20-7E, U+4E00-9FFF。"""
    parts = []
    ordered = sorted(c for c in codes if 0x20 <= c <= 0x10FFFF and not 0xD800 <= c <= 0xDFFF)
    start = prev = None
    for code in ordered:
        if start is None:
            start = prev = code
            continue
        if code == prev + 1:
            prev = code
            continue
        parts.append((start, prev))
        start = prev = code
    if start is not None:
        parts.append((start, prev))
    return ", ".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in parts)


def parse_ranges(spec: str) -> set[int]:
    codes: set[int] = set()
    for part in spec.split(","):
        part = part.strip().replace("U+", "")
        if not part:
            continue
        if "-" in part:
            low, high = part.split("-")
            codes.update(range(int(low, 16), int(high, 16) + 1))
        else:
            codes.add(int(part, 16))
    return codes


def compact_ranges(rest_spec: str, copy_spec: str, max_gap: int = 32) -> str:
    """把「其余片」的 unicode-range 写紧凑：合并长度 ≤ max_gap 的小空隙。

    为什么：其余片是 6,000+ 个码位、空隙密布，精确枚举要写成 35 KB 的 U+… 列表，
    而整份首屏 CSS 才 122 KB——gzip 后的 32.5 KB 里有 16 KB 全在存这串数字。
    合并小空隙后只剩 7 KB，CSS gzip 降到 21.6 KB（首屏阻塞的 CSS 少三分之一）。

    安全性：只合并「空隙里没有任何文案片码位」的段。否则同一个字会同时落进两片，
    声明在后的其余片可能抢到它，把首屏的 86 KB 文案片换成 711 KB 其余片。
    多声明出来的码位都是字体里本就没有字形的位置，浏览器照旧回退到系统字体。
    """
    ordered = sorted(parse_ranges(rest_spec))
    protect = parse_ranges(copy_spec)
    parts: list[list[int]] = [[ordered[0], ordered[0]]]
    for code in ordered[1:]:
        last = parts[-1]
        gap = set(range(last[1] + 1, code))
        if len(gap) <= max_gap and not (protect & gap):
            last[1] = code
        else:
            parts.append([code, code])
    compact = ", ".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in parts)
    print(f"rest range: {len(rest_spec)} → {len(compact)} chars（{len(parts)} 段）")
    return compact


def face_block(name: str, ranges: str) -> str:
    return (
        "@font-face {\n"
        "  font-family: 'Douyin Sans';\n"
        "  font-style: normal;\n"
        "  font-weight: 700;\n"
        "  font-display: swap;\n"
        f"  src: url('../assets/fonts/{name}') format('woff2');\n"
        f"  unicode-range: {ranges};\n"
        "}\n"
    )


def update_css(copy_ranges: str, rest_ranges: str) -> None:
    with io.open(CSS, encoding="utf-8") as fh:
        text = fh.read()
    i = text.find(CSS_START)
    j = text.find(CSS_END)
    if i < 0 or j < 0 or j < i:
        raise SystemExit("index.css 里找不到 @font-face 区块锚点，先确认文件结构")
    header = (
        "/* 抖音美好体：woff2 按 unicode-range 切成两片（由 tooling/fonts/subset-font.py 生成）。\n"
        "   文案片只装源码里用到的字，首屏必下；其余片是剩下全部字形，只有页面真出现生僻字\n"
        "   或用户数据（曲库歌名、访客留言）时才按需下载。\n"
        "   其余片的 unicode-range 只列到「合并 ≤32 个码位的空隙」的粒度：精确枚举是 35 KB\n"
        "   数字，占首屏 CSS 的三成，而多声明的码位都是字体里本来就没有字形的位置。\n"
        "   ttf 不再挂在这两条 @font-face 上：browser-unsupported.html 那条 Route Handler\n"
        "   直接引用它，现代浏览器只走 woff2。 */\n"
    )
    block = (
        header
        + face_block("douyin-sans-copy.woff2", copy_ranges)
        + "\n"
        + face_block("douyin-sans-rest.woff2", rest_ranges)
        + "\n"
    )
    with io.open(CSS, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text[:i] + block + text[j:])
    print("updated", os.path.relpath(CSS, REPO))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--update-css", action="store_true", help="同步改写 src/styles/index.css 的 unicode-range")
    ap.add_argument("--extra-text", action="append", default=[], help="追加字符来源文件（可多次）")
    args = ap.parse_args()

    if not os.path.exists(SRC_TTF):
        raise SystemExit("缺少源字体：" + SRC_TTF)

    chars = collect_chars(args.extra_text)
    if len(chars) < 200:
        raise SystemExit(f"只收到 {len(chars)} 个字符，扫描 src/ 失败，别把整份字体写进文案片")

    stripped = strip_gsub(SRC_TTF)
    all_codes = cmap(SRC_TTF)
    copy_codes = {ord(c) for c in chars if ord(c) in all_codes}
    rest_codes = all_codes - copy_codes
    if not rest_codes:
        raise SystemExit("其余片为空：文案片覆盖了整份字体，切分没有意义")

    tmpdir = tempfile.mkdtemp(prefix="douyin-")
    copy_txt = os.path.join(tmpdir, "copy.txt")
    rest_txt = os.path.join(tmpdir, "rest.txt")
    io.open(copy_txt, "w", encoding="utf-8").write("".join(chr(c) for c in sorted(copy_codes)))
    io.open(rest_txt, "w", encoding="utf-8").write("".join(chr(c) for c in sorted(rest_codes)))

    run_subset(stripped, copy_txt, COPY_WOFF2)
    run_subset(stripped, rest_txt, REST_WOFF2)
    shutil.rmtree(tmpdir, ignore_errors=True)
    shutil.rmtree(os.path.dirname(stripped), ignore_errors=True)

    copy_size = os.path.getsize(COPY_WOFF2)
    rest_size = os.path.getsize(REST_WOFF2)
    print(f"copy: {len(copy_codes)} glyphs → {copy_size} B")
    print(f"rest: {len(rest_codes)} glyphs → {rest_size} B")
    print(f"ttf: {os.path.getsize(SRC_TTF)} B → 首屏只下 {copy_size} B")

    if args.update_css:
        overlap = cmap(COPY_WOFF2) & cmap(REST_WOFF2)
        if overlap:
            print(f"warning: 两片字形重叠 {len(overlap)} 个，按声明顺序文案片优先")
        copy_ranges = to_ranges(cmap(COPY_WOFF2))
        rest_ranges = compact_ranges(to_ranges(cmap(REST_WOFF2)), copy_ranges)
        update_css(copy_ranges, rest_ranges)


if __name__ == "__main__":
    main()
