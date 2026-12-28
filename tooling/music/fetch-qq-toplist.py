#!/usr/bin/env python3
"""定时刷新 QQ 音乐凭证、随机抓取榜单并生成静态播放快照。

设计边界：
- 只在 GitHub Actions 中运行，不提供浏览器可实时调用的 API；
- 不把 Cookie、refresh_token、完整凭证写入快照或日志；
- 生成的 qq-playlist.json 只包含公开元数据和短期 QQ CDN 音频地址；
- QQ 歌词和元数据按 music-source/qq/<歌曲 ID>/ 目录落盘，供本地导入脚本统一生成歌词映射；
- 凭证刷新成功后，把新凭证写到临时文件，由工作流通过 GitHub App 令牌调用 GitHub Secrets API 更新。

用法：
    python3 tooling/music/fetch-qq-toplist.py \
      --output music-source/qq-playlist.json \
      --lyrics-dir music-source/qq \
      --credential-output /tmp/qq-credential.json
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import random
import re
import shutil
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

from qqmusic_api import (
    Client,
    Credential,
    CredentialExpiredError,
    CredentialRefreshError,
    Platform,
)
from qqmusic_api.modules.song import SongFileInfo, SongFileType

QQ_CDN_BASE = "https://isure.stream.qqmusic.qq.com/"
# SDK 将这些码映射为登录态失效；刷新接口会包装成 CredentialRefreshError。
QQ_AUTH_EXPIRED_CODES = {1000, 104400, 104401}
QQ_SONG_PAGE = "https://y.qq.com/n/ryqq/songDetail/{mid}"
DEFAULT_TOP_ID = 26
DEFAULT_LIMIT = 100
DEFAULT_QQ_SOURCE_DIR = "music-source/qq"
REFRESH_THRESHOLD_SECONDS = 24 * 60 * 60
PREFERRED_CHART_KEYWORDS = ("热歌", "飙升", "新歌", "流行", "华语", "排行")
LYRIC_FETCH_CONCURRENCY = 8


def force_refresh_by_default() -> bool:
    """定时快照默认续期；手动运行仍由阈值、FORCE_REFRESH 或命令行参数决定。"""
    return (
        os.getenv("GITHUB_EVENT_NAME") == "schedule"
        or os.getenv("FORCE_REFRESH", "").strip().lower() == "true"
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output",
        default="music-source/qq-playlist.json",
        help="QQ 快照源文件输出路径（默认 music-source/qq-playlist.json）",
    )
    parser.add_argument(
        "--credential-output",
        default=os.getenv("QQ_CREDENTIAL_OUTPUT", ""),
        help="刷新后的完整凭证 JSON 输出路径；未变化时不写文件",
    )
    parser.add_argument(
        "--top-id",
        default=os.getenv("QQ_TOP_ID", "random"),
        help="榜单 ID；random 表示每次运行随机选择一个热门榜，指定正整数时固定榜单",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=int(os.getenv("QQ_MUSIC_LIMIT", str(DEFAULT_LIMIT))),
        help="抓取歌曲数量，最大 100（默认 100）",
    )
    parser.add_argument(
        "--lyrics-dir",
        default=os.getenv("QQ_LYRICS_DIR", DEFAULT_QQ_SOURCE_DIR),
        help="QQ 歌词与元数据的本地落盘目录（默认 music-source/qq）",
    )
    parser.add_argument(
        "--refresh-threshold",
        type=int,
        default=int(os.getenv("QQ_REFRESH_THRESHOLD", str(REFRESH_THRESHOLD_SECONDS))),
        help="剩余有效期低于该秒数时刷新凭证（默认 86400）",
    )
    parser.add_argument(
        "--force-refresh",
        action=argparse.BooleanOptionalAction,
        default=force_refresh_by_default(),
        help="强制刷新凭证；定时运行或 FORCE_REFRESH=true 时默认开启，可用 --no-force-refresh 关闭",
    )
    parser.add_argument(
        "--rotate-top",
        action=argparse.BooleanOptionalAction,
        default=os.getenv("QQ_ROTATE_TOP", "true").strip().lower() != "false",
        help="每次运行随机重新选择榜单；使用 --no-rotate-top 时沿用快照中的榜单",
    )
    parser.add_argument(
        "--check-credential",
        action="store_true",
        help="只验证并续期 QQ 凭证，不抓取榜单、歌词或写入快照",
    )
    args = parser.parse_args()
    if args.limit < 1 or args.limit > 100:
        parser.error("--limit 必须在 1 到 100 之间")
    return args


def write_github_output(key: str, value: str) -> None:
    output_path = os.getenv("GITHUB_OUTPUT")
    if not output_path:
        return
    with Path(output_path).open("a", encoding="utf-8") as handle:
        handle.write(f"{key}={value}\n")


def normalize_uin(uin: str) -> str:
    """QQ Cookie 中的 uin 常见为 o0123456789，CGI/SDK 需要纯数字。"""
    return re.sub(r"^o0+", "", str(uin).strip())


def parse_cookie(cookie: str) -> dict[str, str]:
    result: dict[str, str] = {}
    for part in cookie.split(";"):
        if "=" not in part:
            continue
        key, value = part.split("=", 1)
        key = key.strip()
        if key:
            result[key] = value.strip()
    return result


def load_credential() -> tuple[Credential, bool]:
    """从 QQ_MUSIC_CREDENTIAL 或 QQ_MUSIC_COOKIE 构造凭证。

    返回 (凭证, 是否支持 refresh_token 自动续期)。
    """
    raw_credential = os.getenv("QQ_MUSIC_CREDENTIAL", "").strip()
    if raw_credential:
        try:
            data = json.loads(raw_credential)
        except json.JSONDecodeError as exc:
            raise RuntimeError("QQ_MUSIC_CREDENTIAL 不是合法 JSON") from exc
        if not isinstance(data, dict):
            raise RuntimeError("QQ_MUSIC_CREDENTIAL 必须是 JSON 对象")
        credential = Credential.model_validate(data)
        if not credential.is_valid():
            raise RuntimeError("QQ_MUSIC_CREDENTIAL 缺少有效的 musicid/musickey")
        return credential, bool(credential.refresh_token)

    cookie = os.getenv("QQ_MUSIC_COOKIE", "").strip()
    if cookie:
        cookies = parse_cookie(cookie)
        uin = normalize_uin(cookies.get("uin") or cookies.get("UIN") or "")
        music_key = (
            cookies.get("qqmusic_key")
            or cookies.get("qm_keyst")
            or cookies.get("qmusic_key")
            or ""
        )
        if not uin.isdigit() or not music_key:
            raise RuntimeError("QQ_MUSIC_COOKIE 缺少 uin 或 qqmusic_key/qm_keyst")
        credential = Credential.model_validate(
            {
                "musicid": int(uin),
                "str_musicid": uin,
                "musickey": music_key,
            }
        )
        return credential, False

    raise RuntimeError("未配置 QQ_MUSIC_CREDENTIAL 或 QQ_MUSIC_COOKIE")


def credential_expires_at(credential: Credential) -> int | None:
    if credential.musickey_create_time and credential.key_expires_in:
        return int(credential.musickey_create_time) + int(credential.key_expires_in)
    return None


async def ensure_fresh_credential(
    client: Client,
    credential: Credential,
    *,
    force: bool,
    threshold_seconds: int,
    strict_refresh: bool = False,
) -> tuple[Credential, bool, int | None]:
    expires_at = credential_expires_at(credential)
    remaining = None if expires_at is None else expires_at - int(time.time())
    should_refresh = force or expires_at is None or (
        remaining is not None and remaining < threshold_seconds
    )

    if not should_refresh:
        hours = "未知" if remaining is None else f"{remaining / 3600:.1f}"
        print(f"[qq-music] 凭证有效，剩余约 {hours} 小时")
        return credential, False, expires_at

    if not credential.refresh_token:
        if strict_refresh:
            raise RuntimeError(
                "QQ 凭证没有 refresh_token，无法验证自动续期；"
                "请重新扫码登录并更新 QQ_MUSIC_CREDENTIAL"
            )
        if expires_at is not None and remaining is not None and remaining > 0:
            print("[qq-music] 凭证即将过期，但未配置 refresh_token；本次继续使用旧凭证")
            return credential, False, expires_at
        raise RuntimeError("QQ 凭证已过期且没有 refresh_token，无法自动续期")

    print("[qq-music] 凭证需要刷新，正在调用 QQ 登录接口")
    try:
        refreshed = await client.login.refresh_credential(credential)
    except CredentialRefreshError as exc:
        if exc.code in QQ_AUTH_EXPIRED_CODES:
            raise RuntimeError(
                "QQ 服务端判定登录态已失效（code="
                f"{exc.code}）；本地 musickey 有效期不能证明 refresh_token 仍可用，"
                "请重新扫码登录并更新 QQ_MUSIC_CREDENTIAL"
            ) from exc

        # 快照任务在临近过期且旧凭证仍可用时允许刷新接口偶发失败；
        # 独立健康检查的目的就是验证刷新链路，因此不能降级为旧凭证有效。
        if not strict_refresh and expires_at is not None and remaining is not None and remaining > 0:
            print(f"[qq-music] 刷新失败但旧凭证仍有效：{exc.code or 'unknown'}")
            return credential, False, expires_at
        raise RuntimeError(f"QQ 凭证刷新失败：{exc}") from exc

    changed = refreshed != credential
    if changed:
        print("[qq-music] 凭证已刷新，将通过 GitHub App 令牌更新 GitHub Secret")
    else:
        print("[qq-music] 刷新接口返回的凭证没有变化")
    return refreshed, changed, credential_expires_at(refreshed)


def read_previous_top_id(output_path: Path) -> int | None:
    if not output_path.exists():
        return None
    try:
        data = json.loads(output_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(data, dict):
        return None
    value = data.get("topId")
    try:
        top_id = int(value)
    except (TypeError, ValueError):
        return None
    return top_id if top_id > 0 else None


async def resolve_top_id(
    client: Client,
    requested: str,
    output_path: Path,
    *,
    rotate: bool,
) -> tuple[int, str]:
    if requested and requested.lower() != "random":
        top_id = int(requested)
        if top_id <= 0:
            raise ValueError("QQ_TOP_ID 必须是正整数")
        return top_id, ""

    if not rotate:
        previous = read_previous_top_id(output_path)
        if previous:
            print(f"[qq-music] 沿用已提交榜单 topId={previous}")
            return previous, ""

    try:
        category = await client.top.get_category()
        charts: list[tuple[int, str]] = []
        for group in category.group:
            for chart in group.toplist:
                if chart.id > 0 and chart.name:
                    charts.append((chart.id, chart.name))

        preferred = [
            item
            for item in charts
            if any(keyword in item[1] for keyword in PREFERRED_CHART_KEYWORDS)
        ]
        pool = preferred or charts
        if pool:
            top_id, top_name = random.SystemRandom().choice(pool)
            print(f"[qq-music] 随机选择榜单：{top_id} {top_name}")
            return top_id, top_name
    except Exception as exc:  # noqa: BLE001 - 榜单分类是可选增强，失败时回退默认榜
        print(f"[qq-music] 获取榜单分类失败，回退默认热歌榜：{type(exc).__name__}")

    return DEFAULT_TOP_ID, "QQ 音乐热歌榜"


def song_artist_names(song: Any) -> str:
    return ", ".join(
        singer.name for singer in song.singer if getattr(singer, "name", "")
    )


def safe_track_id(mid: str) -> str:
    """生成可作为文件名和歌词映射键的 QQ 曲目 ID。"""
    cleaned = re.sub(r"[^A-Za-z0-9_-]+", "-", str(mid or "").strip())
    return f"qq-{cleaned}" if cleaned else "qq-unknown"


def write_text_atomic(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(content, encoding="utf-8")
    temporary.replace(path)


def prepare_qq_source_dir(lyrics_dir: Path) -> None:
    """清理上一轮生成的 QQ 歌词目录，避免随机歌单切换后残留旧歌曲文件。"""
    if lyrics_dir.exists():
        shutil.rmtree(lyrics_dir)
    lyrics_dir.mkdir(parents=True, exist_ok=True)


async def fetch_and_save_lyric(
    client: Client,
    song: Any,
    track: dict[str, Any],
    lyrics_dir: Path,
    semaphore: asyncio.Semaphore,
) -> bool:
    mid = str(song.mid or "")
    track_id = str(track["id"])
    if not mid:
        return False

    async with semaphore:
        try:
            lyric_response = await client.lyric.get_lyric(mid)
        except Exception as exc:  # noqa: BLE001 - 单首歌词失败不应阻塞音频快照
            print(f"[qq-music] 歌词获取失败 {track_id}: {type(exc).__name__}")
            return False

    lyric_text = (lyric_response.lyric or lyric_response.trans or "").strip()
    if not lyric_text or not any(
        line.lstrip().startswith("[") for line in lyric_text.splitlines()
    ):
        print(f"[qq-music] 暂无可用 LRC 歌词：{track_id}")
        return False

    song_dir = lyrics_dir / track_id
    write_text_atomic(song_dir / "lyrics.lrc", lyric_text + "\n")

    meta = {
        "title": track.get("title", ""),
        "artist": track.get("artist", ""),
        "album": track.get("album", ""),
        "source": "qq",
        "qqMid": mid,
        "pageUrl": track.get("pageUrl", ""),
        "duration": track.get("duration"),
    }
    write_text_atomic(
        song_dir / "meta.json",
        json.dumps(meta, ensure_ascii=False, indent=2) + "\n",
    )
    return True


def build_track(song: Any, audio_url: str | None) -> dict[str, Any]:
    mid = str(song.mid or "")
    album = song.album
    album_name = getattr(album, "name", "") or getattr(album, "title", "") or ""
    cover = song.cover_url(300) if hasattr(song, "cover_url") else ""

    track: dict[str, Any] = {
        "id": safe_track_id(mid),
        "source": "qq",
        "title": song.title or song.name or "未知歌曲",
        "artist": song_artist_names(song),
        "album": album_name,
        "qqMid": mid,
        "pageUrl": QQ_SONG_PAGE.format(mid=mid),
        "duration": int(song.interval or 0) or None,
    }
    if cover:
        track["cover"] = cover
    if audio_url:
        track["audio"] = audio_url
    return track


async def fetch_snapshot(
    credential: Credential,
    top_id: int,
    limit: int,
    lyrics_dir: Path,
) -> tuple[int, list[dict[str, Any]], str, int | None, int]:
    async with Client(credential=credential, platform=Platform.ANDROID) as client:
        try:
            detail = await client.top.get_detail(top_id, num=limit)
        except Exception:
            if top_id == DEFAULT_TOP_ID:
                raise
            print(f"[qq-music] topId={top_id} 拉取失败，回退默认热歌榜 {DEFAULT_TOP_ID}")
            detail = await client.top.get_detail(DEFAULT_TOP_ID, num=limit)
            top_id = DEFAULT_TOP_ID

        songs = list(detail.songs)
        if not songs:
            raise RuntimeError(f"榜单 {top_id} 没有返回歌曲")

        file_infos = [SongFileInfo(mid=song.mid) for song in songs if song.mid]
        url_response = await client.song.get_song_urls(
            file_infos,
            file_type=SongFileType.MP3_128,
        )
        url_by_mid: dict[str, str] = {}
        for item in url_response.data:
            if item.result == 0 and item.purl:
                url_by_mid[item.mid] = urljoin(QQ_CDN_BASE, item.purl)

        tracks: list[dict[str, Any]] = []
        playable_songs: list[tuple[Any, dict[str, Any]]] = []
        for song in songs:
            if not song.mid:
                continue
            audio_url = url_by_mid.get(song.mid)
            # 无版权、设备限制或 VKey 失败的曲目不进入可播放列表；
            # 保留官方详情页会让静态播放器出现无法播放的行，因此这里直接跳过。
            if not audio_url:
                continue
            track = build_track(song, audio_url)
            tracks.append(track)
            playable_songs.append((song, track))

        prepare_qq_source_dir(lyrics_dir)
        semaphore = asyncio.Semaphore(LYRIC_FETCH_CONCURRENCY)
        lyric_results = await asyncio.gather(
            *(
                fetch_and_save_lyric(
                    client,
                    song,
                    track,
                    lyrics_dir,
                    semaphore,
                )
                for song, track in playable_songs
            ),
            return_exceptions=False,
        )
        lyric_count = sum(bool(result) for result in lyric_results)

        top_name = detail.info.name or detail.info.title_detail or "QQ 音乐热歌榜"
        audio_expires_at = None
        if url_response.expiration:
            audio_expires_at = datetime.fromtimestamp(
                time.time() + int(url_response.expiration),
                tz=timezone.utc,
            ).isoformat()
        return top_id, tracks, top_name, audio_expires_at, lyric_count


def write_snapshot(
    output_path: Path,
    *,
    top_id: int,
    top_name: str,
    tracks: list[dict[str, Any]],
    credential_expires_at: int | None,
    audio_expires_at: str | None,
) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "schemaVersion": 1,
        "source": "qq",
        "topId": top_id,
        "topName": top_name,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "credentialExpiresAt": (
            datetime.fromtimestamp(credential_expires_at, tz=timezone.utc).isoformat()
            if credential_expires_at
            else None
        ),
        "audioExpiresAt": audio_expires_at,
        "tracks": tracks,
    }
    temporary = output_path.with_suffix(output_path.suffix + ".tmp")
    temporary.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    temporary.replace(output_path)


async def main_async(args: argparse.Namespace) -> int:
    output_path = Path(args.output)
    credential, refreshable = load_credential()

    async with Client(credential=credential, platform=Platform.ANDROID) as client:
        credential, changed, expires_at = await ensure_fresh_credential(
            client,
            credential,
            force=args.force_refresh,
            threshold_seconds=args.refresh_threshold,
            strict_refresh=args.check_credential,
        )

    write_github_output("credential_refreshable", "true" if refreshable else "false")
    if expires_at is not None:
        write_github_output("credential_expires_at", str(expires_at))

    if changed and args.credential_output:
        credential_path = Path(args.credential_output)
        credential_path.parent.mkdir(parents=True, exist_ok=True)
        credential_path.write_text(
            json.dumps(credential.model_dump(by_alias=True, mode="json"), ensure_ascii=False),
            encoding="utf-8",
        )
        write_github_output("credential_changed", "true")

    if args.check_credential:
        if changed:
            print("[qq-music] 凭证健康检查通过：refresh_token 已成功续期")
        else:
            print("[qq-music] 凭证健康检查通过：当前凭证可继续使用")
        return 0

    lyrics_dir = Path(args.lyrics_dir)

    # 选榜和换链使用刷新后的凭证。
    async with Client(credential=credential, platform=Platform.ANDROID) as client:
        top_id, random_name = await resolve_top_id(
            client,
            args.top_id,
            output_path,
            rotate=args.rotate_top,
        )
        top_id, tracks, top_name, audio_expires_at, lyric_count = await fetch_snapshot(
            credential,
            top_id,
            args.limit,
            lyrics_dir,
        )

    if not tracks:
        raise RuntimeError("没有任何歌曲获得可用播放地址")

    write_snapshot(
        output_path,
        top_id=top_id,
        top_name=random_name or top_name,
        tracks=tracks,
        credential_expires_at=expires_at,
        audio_expires_at=audio_expires_at,
    )
    print(
        f"[qq-music] 已写入 {output_path}：topId={top_id}，"
        f"可播放曲目 {len(tracks)} 首，歌词 {lyric_count} 份"
    )
    return 0


def main() -> int:
    args = parse_args()
    try:
        return asyncio.run(main_async(args))
    except CredentialExpiredError as exc:
        print(
            "[qq-music] 失败：QQ 登录凭证已被服务端拒绝，"
            "请重新扫码登录并更新 QQ_MUSIC_CREDENTIAL",
            file=sys.stderr,
        )
        print(f"[qq-music] 原始错误：{exc}", file=sys.stderr)
        return 1
    except Exception as exc:  # noqa: BLE001 - 工作流需要看到明确失败原因
        print(f"[qq-music] 失败：{type(exc).__name__}: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
