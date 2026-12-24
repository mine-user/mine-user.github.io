'use client';

import { useSyncExternalStore } from 'react';
import { getAnalyticsDeployment, subscribeAnalyticsDeployment } from './deployment';

/**
 * 订阅统计服务的部署形态判定结果。
 *
 * 三个快照函数都返回 deployment.ts 里的同一个 state 引用
 * （只在整个对象变化时换引用），因此不会因新对象引用触发额外渲染；
 * 服务端快照取构建期就能确定的初始状态，与客户端首帧一致。
 */
export function useAnalyticsDeployment() {
  return useSyncExternalStore(
    subscribeAnalyticsDeployment,
    getAnalyticsDeployment,
    getAnalyticsDeployment,
  );
}
