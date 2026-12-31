import React from 'react';

import { BasicsProps } from '@/components/ui/types';

import { SITE_SIGNATURE } from '@/config/site';
import { cn } from '@/lib/utils';

const SIGNATURE = SITE_SIGNATURE;

type IDescriptionProps = BasicsProps & {
  /** 自动化环境（部署截图）跳过逐字揭示动画 */
  instant?: boolean;
};

/**
 * 首屏副标题签名（`<h2>`）。
 *
 * 文案始终完整存在于静态 HTML 里，逐字出现的观感改由 CSS 的 clip-path 揭示完成
 * （见 styles/index.css 的 .profile-description-typing）。原先用 JS 打字机从空字符串
 * 开始，SSR 输出的是一个空 `<h2>`——无障碍与内容抽取工具会判定为「空标题」，
 * 副标题对搜索引擎和 AI 抽取也不可见。改成 CSS 后：文本常在、不再依赖水合、
 * 少了每帧 setState，动画时长与原来一致（约 150 ms）。
 */
export const Description: React.FC<IDescriptionProps> = ({ className, style, instant = false }) => (
  <div
    className={cn(
      // 父级（home 里的 flex-col items-center）已负责水平居中；
      // min-width 由 .profile-description 统一控制，避免揭示过程中整行左右抖动。
      'profile-description relative flex h-7 w-fit items-center justify-center gap-1',
      className,
    )}
    style={style}
  >
    <h2
      className={cn(
        'font-mono text-lg font-normal text-[#ecf6ff]/85',
        !instant && 'profile-description-typing',
      )}
    >
      {SIGNATURE.split('·').map((part, index) => (
        <React.Fragment key={index}>
          {index > 0 && <span className="text-[#0295e5]">·</span>}
          {part}
        </React.Fragment>
      ))}
    </h2>
  </div>
);
