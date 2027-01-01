'use client';

import React from 'react';

import { AvatarStatus } from './status';

import { reportAvatarFailure } from './recovery';

type IAvatarErrorBoundaryProps = {
  /** 用户点「重试」时重建实例 */
  onRetry: () => void;
  children: React.ReactNode;
};

type IAvatarErrorBoundaryState = {
  failed: boolean;
};

/**
 * 形象是本页唯一按需拉取的大块运行时（Pixi + Live2D，样式里那 380 KB 的 chunk）。
 * 一旦这个 chunk 拿不到，React 的 lazy 会把错误抛进渲染：没有边界时整棵页面树
 * 会被卸载，用户只看到一个永远转圈的方框，其它交互也跟着失效。
 *
 * 这里把错误收在形象区域内：失败的 chunk 由首帧脚本的统一自愈（带 `_r` 重新导航）
 * 负责修复，本地先退化成可点重试的静态状态，页面其余部分不受影响。
 */
export class AvatarErrorBoundary extends React.Component<
  IAvatarErrorBoundaryProps,
  IAvatarErrorBoundaryState
> {
  state: IAvatarErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): IAvatarErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    reportAvatarFailure('chunk', error);
  }

  private handleRetry = (): void => {
    this.setState({ failed: false });
    this.props.onRetry();
  };

  render(): React.ReactNode {
    if (this.state.failed) return <AvatarStatus failed onRetry={this.handleRetry} />;
    return this.props.children;
  }
}
