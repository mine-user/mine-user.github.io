# 本地音乐导入目录

把你**拥有版权或已获授权再分发**的音乐放到这个目录，然后运行：

```bash
bun run music:import
```

脚本会读取 `music-source/` 下**每首歌的子文件夹**，把音频、歌词、封面和元数据复制到 `public/music/`，并生成 `playlist.json` / `lyrics.json`。播放器只读取这些本地文件，不请求任何三方音乐平台。

> `public/music/` 是生成目录，已加入 `.gitignore`，不随仓库提交；`bun run dev` / `bun run build` 执行前会自动运行 `music:import`，也可以手动执行 `bun run music:import`。

## 目录约定：每首歌一个子文件夹

```
music-source/
├── 夜曲/                      # 文件夹名即曲目 ID（空格/非法字符会转为 -）
│   ├── 夜曲.mp3               # 音频（必需，任意文件名）
│   ├── 夜曲.lrc               # 歌词（可选，任意 .lrc）
│   ├── 夜曲.jpg               # 封面（可选，任意图片）
│   └── 夜曲.json              # 元数据（可选）
└── 晴天/
    ├── audio.m4a
    ├── cover.png
    ├── lyrics.lrc
    └── meta.json
```

每个子文件夹内支持的文件：

| 类型 | 必需 | 说明 |
|------|------|------|
| 音频 | 是 | `.mp3` / `.m4a` / `.aac` / `.ogg` / `.wav` / `.flac`；多个音频时优先 `<id>.*`，其次 `audio.*` |
| 歌词 | 否 | `.lrc`（LRC 格式）；优先 `<id>.lrc`，其次 `lyrics.lrc` |
| 封面 | 否 | `.jpg` / `.jpeg` / `.png` / `.webp`；优先 `<id>.*`，其次 `cover.*` |
| 元数据 | 否 | `.json`：`{ "title": "歌名", "artist": "歌手", "album": "专辑" }`；优先 `<id>.json`，其次 `meta.json` |

示例元数据（`夜曲.json` 或 `meta.json`）：

```json
{
  "title": "夜曲",
  "artist": "周杰伦",
  "album": "十一月的萧邦"
}
```

`public/music/` 是生成产物（已 `.gitignore`）。如果只想根据现有生成结果重建清单，可以运行：

```bash
bun tooling/music/import-local.ts --scan
```

正常使用请把歌曲放进 `music-source/<歌曲>/`，再执行 `bun run music:import`（或直接 `bun run dev` / `bun run build`）。

> 注意：仓库与 GitHub Pages 产物是公开的，请勿放入未获授权的版权音乐。
