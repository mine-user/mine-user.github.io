# 本地音乐导入目录

把你**拥有版权或已获授权再分发**的音频放到这个目录，然后运行：

```bash
bun run music:import
```

脚本会复制文件到 `public/music/` 并生成 `playlist.json` / `lyrics.json`，播放器只读取这些本地文件，不请求任何三方音乐平台。

## 文件命名约定（扁平目录，同名配对）

| 文件 | 必需 | 说明 |
|------|------|------|
| `<歌名>.mp3` / `.m4a` / `.aac` / `.ogg` / `.wav` / `.flac` | 是 | 音频文件，文件名即默认曲名 |
| `<歌名>.lrc` | 否 | 歌词（LRC 格式） |
| `<歌名>.jpg` / `.jpeg` / `.png` / `.webp` | 否 | 封面图 |
| `<歌名>.json` | 否 | 元数据：`{ "title": "歌名", "artist": "歌手", "album": "专辑" }` |

示例：

```
music-source/
├── 夜曲.mp3
├── 夜曲.lrc
├── 夜曲.jpg
└── 夜曲.json      # { "title": "夜曲", "artist": "周杰伦", "album": "十一月的萧邦" }
```

也可以跳过本目录，直接把文件放进 `public/music/audio|lyrics|covers/` 后运行：

```bash
bun tooling/music/import-local.ts --scan
```

> 注意：仓库与 GitHub Pages 产物是公开的，请勿放入未获授权的版权音乐。
