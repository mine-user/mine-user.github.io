'use client';

import { useSyncExternalStore } from 'react';
import { getAuthSessionSnapshot, subscribeAuth } from './auth';

/** 服务端快照固定为 null：未登录与「还没校验完」在 SSR 侧不可区分 */
const noSession = () => null;

/** 订阅看板登录态（null = 未登录或还没校验完） */
export function useAnalyticsSession() {
  return useSyncExternalStore(subscribeAuth, getAuthSessionSnapshot, noSession);
}
