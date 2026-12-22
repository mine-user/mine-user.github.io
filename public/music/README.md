# 本地曲库（由导入脚本生成）

本目录存放随项目发布的本地音乐资源与清单，**不要手动修改 `playlist.json` / `lyrics.json`**，由脚本生成：

```bash
bun run music:import
```

目录约定：

- `audio/`：音频文件（`.mp3` / `.m4a` / `.aac` / `.ogg` / `.wav` / `.flac`），文件名（不含扩展名）即曲目 ID
- `audio/<id>.json`：可选元数据 `{ "title", "artist", "album" }`
- `covers/`：封面图（`.jpg` / `.jpeg` / `.png` / `.webp`），文件名与曲目 ID 一致
- `lyrics/`：歌词文件 `<id>.lrc`
- `playlist.json`：曲目清单（播放器读取）
- `lyrics.json`：歌词映射（播放器读取）

导入源目录约定见仓库根目录 `music-source/README.md`：`music-source/<歌曲>/`，每首歌一个子文件夹，文件夹名即曲目 ID。
