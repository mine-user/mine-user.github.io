/// <reference types="bun-types" />

import { expect, test } from 'bun:test';

import type { MusicTrack } from '@/config/site';

import { mergeMusicTracks } from './merge-tracks';

const jamendoTrack: MusicTrack = {
  id: 'jamendo-123',
  title: 'Independent Song',
  artist: 'Independent Artist',
  album: 'Independent Album',
  audio: 'https://audio.jamendo.example/track.mp3',
  cover: 'https://cover.jamendo.example/track.jpg',
  pageUrl: 'https://www.jamendo.com/track/123',
  licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  licenseName: 'CC BY-NC-SA 4.0',
  duration: 180,
  source: 'jamendo',
};

test('本地音频覆盖同 ID 的 Jamendo 曲目，并保留外部元数据', () => {
  const localTrack: MusicTrack = {
    id: 'jamendo-123',
    title: 'jamendo-123',
    audio: '/music/audio/jamendo-123.mp3',
  };

  const result = mergeMusicTracks([localTrack], [jamendoTrack]);

  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({
    id: 'jamendo-123',
    title: 'Independent Song',
    artist: 'Independent Artist',
    album: 'Independent Album',
    audio: '/music/audio/jamendo-123.mp3',
    cover: 'https://cover.jamendo.example/track.jpg',
    source: 'jamendo',
    pageUrl: 'https://www.jamendo.com/track/123',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    licenseName: 'CC BY-NC-SA 4.0',
    duration: 180,
  });
});

test('本地曲目在前、Jamendo 在后时仍按首次出现顺序去重', () => {
  const localTrack: MusicTrack = {
    id: 'jamendo-123',
    title: '本地歌名',
    artist: '本地歌手',
    audio: '/music/audio/jamendo-123.mp3',
    cover: '/music/covers/jamendo-123.jpg',
  };

  const result = mergeMusicTracks([localTrack], [jamendoTrack]);

  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({
    title: '本地歌名',
    artist: '本地歌手',
    audio: '/music/audio/jamendo-123.mp3',
    cover: '/music/covers/jamendo-123.jpg',
    pageUrl: jamendoTrack.pageUrl,
    licenseUrl: jamendoTrack.licenseUrl,
  });
});

test('不同 ID 的本地曲目和 Jamendo 曲目均保留', () => {
  const localOnly: MusicTrack = {
    id: 'local-1',
    title: '本地歌曲',
    audio: '/music/audio/local-1.mp3',
  };
  const jamendoOnly: MusicTrack = { ...jamendoTrack, id: 'jamendo-other' };

  const result = mergeMusicTracks([localOnly], [jamendoOnly]);

  expect(result.map((track) => track.id)).toEqual(['local-1', 'jamendo-other']);
});

test('同 ID 重复条目不会产生多条播放记录', () => {
  const result = mergeMusicTracks([jamendoTrack], [jamendoTrack]);

  expect(result).toHaveLength(1);
  expect(result[0]?.audio).toBe(jamendoTrack.audio);
});

test('Jamendo 曲目作为独立音源保留许可信息', () => {
  const result = mergeMusicTracks([], [jamendoTrack]);

  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject(jamendoTrack);
});

test('同 ID 本地曲目优先，Jamendo 只补齐缺失字段', () => {
  const localTrack: MusicTrack = {
    id: 'jamendo-123',
    title: '本地歌名',
    audio: '/music/audio/local.mp3',
    source: 'local',
  };

  const result = mergeMusicTracks([localTrack], [jamendoTrack]);

  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({
    id: 'jamendo-123',
    title: '本地歌名',
    audio: '/music/audio/local.mp3',
    artist: 'Independent Artist',
    pageUrl: 'https://www.jamendo.com/track/123',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    licenseName: 'CC BY-NC-SA 4.0',
    source: 'local',
  });
});
