# 本地音乐导入目录

把你**拥有版权或已获授权再分发**的音乐放到这个目录，然后运行：

```bash
bun run music:import
```

脚本会读取 `music-source/` 下**每首歌的子文件夹**，把音频、歌词、封面和元数据复制到 `public/music/`，并生成 `playlist.json` / `lyrics.json`。本地曲目不请求任何三方音乐平台。

QQ 音乐热歌榜是另一个音源：GitHub Actions 每次运行随机选择一个热门榜单，抓取最多 100 首可播放歌曲，解析短期 CDN 地址，并把静态快照提交到 `music-source/qq-playlist.json`；同时把 QQ 歌词和元数据按曲目目录写入 `music-source/qq/`。`music:import` 会把快照复制到 `public/music/qq-playlist.json`，把歌词复制到 `public/music/lyrics/` 并生成统一的 `lyrics.json`，播放器合并本地清单和 QQ 曲目，QQ 音频失效时自动切到下一首。

> `public/music/` 整体是生成目录并已加入 `.gitignore`；QQ 快照的源文件 `music-source/qq-playlist.json` 随仓库提交，构建时再复制到静态产物。`bun run dev` / `bun run build` 执行前会自动运行 `music:import`，也可以手动执行 `bun run music:import`。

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

`public/music/` 是生成产物（已 `.gitignore`）。如果只想根据现有生成结果重建清单，可以运行：

```bash
bun tooling/music/import-local.ts --scan
```

正常使用请把歌曲放进 `music-source/<歌曲>/`，再执行 `bun run music:import`（或直接 `bun run dev` / `bun run build`）。

## QQ 音乐随机榜单 Actions 快照

GitHub Pages 没有服务端运行时，浏览器也不能安全携带 QQ Cookie。仓库采用“定时构建并推送静态数据”的方式：GitHub Actions 每小时检查凭证，刷新后随机选择官方榜单、抓取最多 100 首可播放歌曲、解析标准音质地址并拉取歌词，把结果提交到 `music-source/qq-playlist.json` 与 `music-source/qq/`；构建时复制到 `public/music/qq-playlist.json` 和 `public/music/lyrics/`。播放器只读取这些静态文件，不调用实时 QQ API，也不依赖 EdgeOne 函数或其他第三方运行时。

工作流：`.github/workflows/qq-music-snapshot.yml`。  
生成脚本：`tooling/music/fetch-qq-toplist.py`。

### 一次性配置

在仓库 **Settings → Secrets and variables → Actions** 配置：

| 名称 | 类型 | 说明 |
| --- | --- | --- |
| `QQ_MUSIC_CREDENTIAL` | Secret | 完整 QQ 凭证 JSON（推荐），至少包含 `musicid`/`str_musicid`、`musickey`、`refresh_token`；由 `qqmusic-api-python` 登录/刷新接口产出 |
| `QQ_MUSIC_CLIENT_ID` | Secret | GitHub App Client ID（`Iv` 开头，不是数字 App ID）。工作流用它和私钥换取短期 installation token |
| `QQ_MUSIC_APP_PRIVATE_KEY` | Secret | GitHub App 私钥（PEM 全文）。App 需授予本仓库 **Contents: Read and write**、**Secrets: Read and write**，并安装到该仓库 |
| `QQ_MUSIC_COOKIE` | Secret（可选） | 旧版 Cookie；只能拉取和换链，不能自动刷新 `refresh_token` |
| `QQ_TOP_ID` | Variable（可选） | 固定榜单 ID。默认 `random`：每次运行都从官方榜单分类中随机选择；设置为数字时固定使用该榜单 |
| `QQ_MUSIC_LIMIT` | Variable（可选） | 每轮抓取数量，默认 `100`，最大 `100` |
| `QQ_ROTATE_TOP` | Variable（可选） | 是否每次随机换榜，默认 `true`；设为 `false` 且 `QQ_TOP_ID=random` 时沿用快照中的榜单 |
| `QQ_LYRICS_DIR` | Variable（可选） | QQ 歌词和元数据目录，默认 `music-source/qq` |

GitHub App 一次性配置：

1. 在 GitHub 的 **Settings → Developer settings → GitHub Apps → New GitHub App** 创建一个仅用于本仓库自动化的 App；不需要 Webhook。
2. 在 **Repository permissions** 中授予：
   - `Contents`: **Read and write**；
   - `Secrets`: **Read and write**。
3. 将 App 安装到 `mine-user.github.io` 仓库。
4. 在 App 页面生成 PEM 私钥，把 Client ID（`Iv` 开头）和私钥分别写入 `QQ_MUSIC_CLIENT_ID`、`QQ_MUSIC_APP_PRIVATE_KEY`。

工作流每次运行时会用 Client ID/私钥换取短期 installation token；该 token 只在本次 job 内有效，不需要长期 PAT。

手动运行工作流时可以选择：

- `force_refresh`：强制刷新凭证；
- `rotate_top`：是否随机选择榜单，默认开启；
- `top_id`：临时指定榜单 ID；留空时按随机换榜设置执行；
- `limit`：临时指定数量，默认 100。

### 自动续期与提交

1. 工作流每小时运行一次。
2. 当 `musickey_create_time + key_expires_in` 距当前时间不足 24 小时，或手动强制刷新时，脚本调用 `LoginApi.refresh_credential()`。
3. 刷新后的完整凭证先写入 runner 临时文件，再由 `gh secret set QQ_MUSIC_CREDENTIAL` 通过 GitHub App 短期令牌更新 GitHub Secret。内置 `GITHUB_TOKEN` 不能写 Actions Secret，因此不能直接替代 GitHub App 或 PAT。
4. 脚本随机选择榜单（除非指定固定 ID 或关闭换榜），批量请求 `M500` 标准 MP3 地址；无版权、VKey 失败或设备受限的曲目不会进入可播放快照。
5. 对进入快照的曲目并发获取 LRC 歌词，写入 `music-source/qq/<qq-track-id>/lyrics.lrc` 和 `meta.json`；没有可用时间轴歌词的曲目只保留音频与元数据。
6. 快照与 QQ 歌词目录一起提交，提交信息为 `chore(music): update QQ playlist snapshot and lyrics [skip release]`。这里不能使用 `[skip ci]`，因为提交需要触发 Pages 构建；`[skip release]` 只让自动发版工作流跳过，避免每小时产生一个 Release。

### 限制

- QQ CDN 地址是短期签名链接，若快照未及时更新，播放器可能遇到音频加载失败并自动切歌。
- QQ 歌词由接口返回并随快照提交；歌词版权归原权利人所有，公开仓库只适合个人学习或已获授权的使用场景。
- 榜单分类、版权、音质、设备限制、歌词接口和登录态可能变化；脚本只保证把当前可解析的曲目和歌词写入快照。
- 不要把 Cookie、`refresh_token`、完整凭证、GitHub App 私钥、PAT 或日志中的敏感字段提交到仓库、前端包、静态 JSON、Issue 或文档。
- 仓库与 Pages 产物公开，请勿放入未获授权的版权音乐、歌词或其他素材。
