/// <reference types="bun-types" />

import { expect, test } from 'bun:test';

import { stripLrcTags } from './lyrics';

test('移除 LRC 时间、元数据和逐字标签', () => {
  expect(
    stripLrcTags('[00:01.00]<00:01.00>Hello <00:01.50>world'),
  ).toBe('Hello world');
  expect(stripLrcTags('[ar:Artist][ti:Title]歌词')).toBe('歌词');
});

test('嵌套或畸形标签不会在删除后重组为新标签', () => {
  expect(stripLrcTags('<<script>alert(1)</script>')).toBe('alert(1)');
  expect(stripLrcTags('<img src=x onerror=alert(1)>')).toBe('');
});

test('未闭合的普通尖括号保留，后续 LRC 标签仍能移除', () => {
  expect(stripLrcTags('<3 [00:01.00]hello')).toBe('<3 hello');
});
