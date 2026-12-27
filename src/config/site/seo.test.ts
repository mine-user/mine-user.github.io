/// <reference types="bun-types" />

import { expect, test } from 'bun:test';

import {
  SITE_APPLE_SPLASH_SCREENS,
  getAppleSplashMediaQueries,
  getAppleSplashOrientation,
  getLargestAppleSplashScreen,
} from './seo';

test('旧 iOS 使用包含 device-height 的精确查询', () => {
  expect(
    getAppleSplashMediaQueries({
      width: 393,
      height: 852,
      ratio: 3,
    }).exact,
  ).toBe(
    '(orientation: portrait) and (device-width: 393px) and ' +
      '(device-height: 852px) and (-webkit-device-pixel-ratio: 3)',
  );
});

test('iOS 26/27 回退查询不依赖 device-height', () => {
  const queries = getAppleSplashMediaQueries({
    width: 393,
    height: 852,
    ratio: 3,
  });

  expect(queries.compatible).toBe(
    '(orientation: portrait) and (device-width: 393px) and ' +
      '(-webkit-device-pixel-ratio: 3)',
  );
  expect(queries.widthRatio).toBe(
    '(device-width: 393px) and (-webkit-device-pixel-ratio: 3)',
  );
});

test('横屏设备按宽高比推断方向，显式方向优先', () => {
  expect(
    getAppleSplashMediaQueries({ width: 890, height: 626, ratio: 3 }).exact,
  ).toContain('(orientation: landscape)');

  expect(
    getAppleSplashMediaQueries({
      width: 1024,
      height: 1366,
      ratio: 2,
      orientation: 'portrait',
    }).compatible,
  ).toContain('(orientation: portrait)');
});

test('每个方向都能选出最大兜底启动图', () => {
  expect(getAppleSplashOrientation({ width: 890, height: 626, ratio: 3 })).toBe('landscape');
  expect(getLargestAppleSplashScreen('portrait')).toMatchObject({
    width: 1032,
    height: 1376,
    ratio: 2,
  });
  expect(getLargestAppleSplashScreen('landscape')).toMatchObject({
    width: 1376,
    height: 1032,
    ratio: 2,
  });
});

test('设备表中的每个尺寸都生成多层有效查询', () => {
  expect(SITE_APPLE_SPLASH_SCREENS.length).toBeGreaterThan(0);

  for (const screen of SITE_APPLE_SPLASH_SCREENS) {
    const queries = getAppleSplashMediaQueries(screen);
    expect(queries.exact).toContain(`(device-height: ${screen.height}px)`);
    expect(queries.compatible).not.toContain('device-height');
    expect(queries.widthRatio).not.toContain('device-height');
    expect(queries.widthRatio).not.toContain('orientation');
    expect(queries.exact).toContain(`(device-width: ${screen.width}px)`);
    expect(queries.compatible).toContain(`(device-width: ${screen.width}px)`);
    expect(queries.widthRatio).toContain(`(device-width: ${screen.width}px)`);
  }
});
