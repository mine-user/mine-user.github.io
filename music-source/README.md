# 本地音乐导入目录

把你**拥有版权或已获授权再分发**的音乐放到这个目录，然后运行：

```bash
bun run music:import
```

脚本会读取 `music-source/` 下**每首歌的子文件夹**，把音频、歌词、封面和元数据复制到 `public/music/`，并生成 `playlist.json` / `lyrics.json`。本地曲目不请求任何三方音乐平台。

QQ 音乐热歌榜是另一个音源：GitHub Actions 每次运行随机选择一个热门榜单，抓取最多 100 首可播放歌曲，解析短期 CDN 地址，并把静态快照提交到 `music-source/qq-playlist.json`；同时把 QQ 歌词和元数据按曲目目录写入 `music-source/qq/`。`music:import` 会把快照复制到 `public/music/qq-playlist.json`，把歌词复制到 `public/music/lyrics/` 并生成统一的 `lyrics.json`，播放器按曲目 ID 合并本地清单和 QQ 曲目；同 ID 时本地音频、封面和元数据优先，QQ 字段作为兜底，QQ 音频失效时自动切到下一首。

另有独立的 `qq-credential-health.yml` 每日巡检：它只强制验证 `refresh_token` 能否续期，不抓榜、不写歌词、不提交音乐快照。刷新成功后会把轮换后的完整凭证写回 `QQ_MUSIC_CREDENTIAL`；若 QQ 服务端判定登录态失效，或当前只有旧 Cookie、没有 `refresh_token`，巡检会失败并提示重新扫码。快照工作流仍保留“临近过期才续期、旧凭证在本地仍有效时允许刷新接口偶发失败”的降级策略；健康巡检使用严格模式，避免把刷新链路故障误报成成功。

Jamendo 是另一个无需用户 Cookie 的官方音源：Actions 使用 `JAMENDO_CLIENT_ID` 调用 Jamendo Tracks API，自动分页拉取最多 1000 首允许流媒体播放的曲目，在本地随机打乱顺序后，把静态快照提交到 `music-source/jamendo-playlist.json`。`music:import` 会复制到 `public/music/jamendo-playlist.json`，播放器按 `jamendo-<track-id>` 合并；Jamendo 曲目保留作者、官方详情页、许可名称和许可链接，不会下载或缓存音频文件。

Jamendo 官方排序参数没有 `random`，因此这里的“随机”是指分页拉取结果后在快照生成端洗牌；默认从热门曲目池中获取最多 1000 首，每次自动运行的列表顺序不同。Jamendo 主要是独立音乐和按 CC/商业许可发布的曲目，不是华语热歌榜的等价替代。需要启用时，在仓库 Variables 中设置 `JAMENDO_ENABLED=true`，并在 Secrets 中配置 `JAMENDO_CLIENT_ID`；可选 `JAMENDO_LIMIT`、`JAMENDO_TAGS` 和 `JAMENDO_LANG`。

> `public/music/` 整体是生成目录并已加入 `.gitignore`；QQ/Jamendo 快照的源文件随仓库提交，构建时再复制到静态产物。`bun run dev` / `bun run build` 执行前会自动运行 `music:import`，也可以手动执行 `bun run music:import`。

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

QQ 曲目没有本地音频文件，Actions 会把歌词和元数据按相同的“每首歌一个目录”约定生成到 `music-source/qq/`：

```text
music-source/
├── 夜曲/
│   ├── 夜曲.mp3
│   ├── 夜曲.lrc
│   ├── 夜曲.jpg
│   └── 夜曲.json
└── qq/
    └── qq-<songmid>/
        ├── lyrics.lrc
        └── meta.json
```

QQ 音频仍使用快照中的短期 HTTPS 地址；`music:import` 会把 `music-source/qq/<id>/lyrics.lrc` 复制为 `public/music/lyrics/<id>.lrc`，因此播放器可以和本地曲目一样读取歌词。

如果要为某首 QQ 曲目使用自己拥有授权的本地音频，不要把音频放进 `music-source/qq/<id>/`：该目录由 Actions 生成和清理，导入脚本也只从中同步歌词与封面。请在 `music-source/` 顶层建立同名 ID 目录，例如 `music-source/qq-<songmid>/`，放入音频和可选的封面、歌词、`meta.json`。导入后播放器会把它与 QQ 快照合并为同一条记录，并优先播放本地音频；本地缺少歌名、歌手或封面时，仍沿用 QQ 快照中的信息。

`public/music/` 是生成产物（已 `.gitignore`）。如果只想根据现有生成结果重建清单，可以运行：

```bash
bun tooling/music/import-local.ts --scan
```

正常使用请把歌曲放进 `music-source/<歌曲>/`，再执行 `bun run music:import`（或直接 `bun run dev` / `bun run build`）。
