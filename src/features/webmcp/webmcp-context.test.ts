/// <reference types="bun-types" />

import { afterEach, expect, test } from 'bun:test';

import { getWebMcpContext } from './webmcp-context';

const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

afterEach(() => {
  if (originalDocument) {
    Object.defineProperty(globalThis, 'document', originalDocument);
  } else {
    delete (globalThis as Partial<typeof globalThis>).document;
  }

  if (originalNavigator) {
    Object.defineProperty(globalThis, 'navigator', originalNavigator);
  }
});

test('优先使用现行的 document.modelContext', () => {
  const documentContext = { registerTool: async () => undefined };
  const navigatorContext = { registerTool: async () => undefined };

  Object.defineProperty(globalThis, 'document', {
    value: { modelContext: documentContext },
    configurable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: { modelContext: navigatorContext },
    configurable: true,
  });

  expect(getWebMcpContext()).toBe(documentContext);
});

test('document 没有上下文时回退到旧版 navigator.modelContext', () => {
  const navigatorContext = { registerTool: async () => undefined };

  Object.defineProperty(globalThis, 'document', {
    value: {},
    configurable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: { modelContext: navigatorContext },
    configurable: true,
  });

  expect(getWebMcpContext()).toBe(navigatorContext);
});

test('没有可用上下文时返回 undefined', () => {
  Object.defineProperty(globalThis, 'document', {
    value: {},
    configurable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: {},
    configurable: true,
  });

  expect(getWebMcpContext()).toBeUndefined();
});
