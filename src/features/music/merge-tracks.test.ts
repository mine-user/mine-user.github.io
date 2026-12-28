/// <reference types="bun-types" />

import { expect, test } from 'bun:test';

import type { MusicTrack } from '@/config/site';

import { mergeMusicTracks } from './merge-tracks';

const qqTrack: MusicTrack = {
  id: 'qq-000example',
  title: 'QQ 歌名',
  artist: 'QQ 歌手',
  album: 'QQ 专辑',
  audio: 'https://example.com/qq.mp3',
  cover: 'https://example.com/qq.jpg',
  source: 'qq',
  qqMid: '000example',
  pageUrl: 'https://y.qq.com/n/ryqq/songDetail/000example',
  duration: 240,
};

test('本地音频覆盖同 ID 的 QQ 曲目，并保留 QQ 元数据', () => {
  const localTrack: MusicTrack = {
    id: 'qq-000example',
    title: 'qq-000example',
    audio: '/music/audio/qq-000example.mp3',
  };

  const result = mergeMusicTracks([localTrack], [qqTrack]);

  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({
    id: 'qq-000example',
    title: 'QQ 歌名',
    artist: 'QQ 歌手',
    album: 'QQ 专辑',
    audio: '/music/audio/qq-000example.mp3',
    cover: 'https://example.com/qq.jpg',
    source: 'qq',
    qqMid: '000example',
    pageUrl: 'https://y.qq.com/n/ryqq/songDetail/000example',
    duration: 240,
  });
});

test('QQ 在前、本地在后时仍按首次出现顺序去重', () => {
  const localTrack: MusicTrack = {
    id: 'qq-000example',
    title: '本地歌名',
    artist: '本地歌手',
    audio: '/music/audio/qq-000example.mp3',
    cover: '/music/covers/qq-000example.jpg',
  };

  const result = mergeMusicTracks([], [qqTrack, localTrack]);

  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({
    title: '本地歌名',
    artist: '本地歌手',
    audio: '/music/audio/qq-000example.mp3',
    cover: '/music/covers/qq-000example.jpg',
    pageUrl: qqTrack.pageUrl,
  });
});

test('不同 ID 的本地曲目和 QQ 曲目均保留', () => {
  const localOnly: MusicTrack = {
    id: 'local-1',
    title: '本地歌曲',
    audio: '/music/audio/local-1.mp3',
  };
  const qqOnly: MusicTrack = { ...qqTrack, id: 'qq-other' };

  const result = mergeMusicTracks([localOnly], [qqOnly]);

  expect(result.map((track) => track.id)).toEqual(['local-1', 'qq-other']);
});

test('同 ID 重复条目不会产生多条播放记录', () => {
  const result = mergeMusicTracks([qqTrack], [qqTrack]);

  expect(result).toHaveLength(1);
  expect(result[0]?.audio).toBe(qqTrack.audio);
});

test('Jamendo 曲目作为独立音源保留许可信息', () => {
  const jamendoTrack: MusicTrack = {
    id: 'jamendo-123',
    title: 'Independent Song',
    artist: 'Artist',
    album: 'Album',
    audio: 'https://audio.jamendo.example/track.mp3',
    cover: 'https://cover.jamendo.example/track.jpg',
    pageUrl: 'https://www.jamendo.com/track/123',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    licenseName: 'CC BY-NC-SA 4.0',
    duration: 180,
    source: 'jamendo',
  };

  const result = mergeMusicTracks([], [], [jamendoTrack]);

  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject(jamendoTrack);
});

test('本地或 QQ 同 ID 曲目优先，Jamendo 只补齐缺失字段', () => {
  const localTrack: MusicTrack = {
    id: 'jamendo-123',
    title: '本地歌名',
    audio: '/music/audio/local.mp3',
    source: 'local',
  };
  const jamendoTrack: MusicTrack = {
    id: 'jamendo-123',
    title: 'Jamendo 歌名',
    artist: 'Jamendo Artist',
    audio: 'https://audio.jamendo.example/track.mp3',
    pageUrl: 'https://www.jamendo.com/track/123',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    licenseName: 'CC BY 4.0',
    source: 'jamendo',
  };

  const result = mergeMusicTracks([localTrack], [], [jamendoTrack]);

  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({
    id: 'jamendo-123',
    title: '本地歌名',
    audio: '/music/audio/local.mp3',
    artist: 'Jamendo Artist',
    pageUrl: 'https://www.jamendo.com/track/123',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'local',
  });
});
