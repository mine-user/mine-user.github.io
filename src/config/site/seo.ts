/**
 * SEO 纯数据（不含资源路径）。
 *
 * 图片 URL 一律来自构建产物，集中在 ./assets.ts；本文件因此没有图片副作用，
 * 可以安全地经 ./index.ts 被客户端组件引用。
 */

/** Twitter/X 账号，不含 @。留空则不输出 twitter:site / twitter:creator */
export const SITE_TWITTER_HANDLE = '';

/** 分享卡片主图尺寸：1200×630，微信 / QQ / Twitter / Telegram 通用 */
export const SITE_SOCIAL_IMAGE_SIZE = {
  width: 1200,
  height: 630,
  type: 'image/png',
} as const;

/**
 * iOS 启动图尺寸表。
 *
 * 旧系统优先使用包含 device-height 的精确查询；iOS 26/27 会把 device-height
 * 误判为 Safari 可见视口高度，因此再输出一份仅按 device-width、像素比和
 * orientation 匹配的回退查询。1024@2 需用 orientation 区分竖屏与横屏。
 */
export type AppleSplashScreen = {
  readonly width: number;
  readonly height: number;
  readonly ratio: number;
  readonly orientation?: 'portrait' | 'landscape';
};

export const SITE_APPLE_SPLASH_SCREENS = [
  { width: 320, height: 568, ratio: 2 },
  { width: 360, height: 780, ratio: 3 },
  { width: 375, height: 667, ratio: 2 },
  { width: 375, height: 812, ratio: 3 },
  { width: 390, height: 844, ratio: 3 },
  { width: 393, height: 852, ratio: 3 },
  { width: 402, height: 874, ratio: 3 },
  { width: 414, height: 896, ratio: 2 },
  { width: 414, height: 896, ratio: 3 },
  { width: 420, height: 912, ratio: 3 },
  { width: 428, height: 926, ratio: 3 },
  { width: 430, height: 932, ratio: 3 },
  { width: 440, height: 956, ratio: 3 },
  { width: 768, height: 1024, ratio: 1 },
  { width: 768, height: 1024, ratio: 2 },
  { width: 810, height: 1080, ratio: 2 },
  { width: 820, height: 1180, ratio: 2 },
  { width: 834, height: 1194, ratio: 2 },
  { width: 834, height: 1210, ratio: 2 },
  { width: 1024, height: 1366, ratio: 2, orientation: 'portrait' },
  { width: 1032, height: 1376, ratio: 2 },
  { width: 1024, height: 768, ratio: 2, orientation: 'landscape' },
  { width: 626, height: 890, ratio: 3 },
  { width: 890, height: 626, ratio: 3 },
  { width: 466, height: 678, ratio: 3 },
  { width: 678, height: 466, ratio: 3 },
  { width: 744, height: 1133, ratio: 2 },
  { width: 1080, height: 810, ratio: 2 },
  { width: 1112, height: 834, ratio: 2 },
  { width: 1133, height: 744, ratio: 2 },
  { width: 1180, height: 820, ratio: 2 },
  { width: 1194, height: 834, ratio: 2 },
  { width: 1210, height: 834, ratio: 2 },
  { width: 1366, height: 1024, ratio: 2 },
  { width: 1376, height: 1032, ratio: 2 },
] as const satisfies readonly AppleSplashScreen[];

/**
 * 返回同一启动图的多组媒体查询。
 *
 * 精确查询放在前面，保证旧 iOS 能按物理屏幕尺寸选择；iOS 26/27 上精确查询
 * 因错误的 device-height 不匹配时，后面的宽松查询仍可命中。方向优先使用
 * 设备表显式声明，缺失时按宽高比推断。最后再提供不含 orientation 的
 * 宽度 + 像素比查询，避免安装态方向判断异常时整条查询失效。
 */
export function getAppleSplashOrientation(
  screen: AppleSplashScreen,
): 'portrait' | 'landscape' {
  return screen.orientation ?? (screen.height >= screen.width ? 'portrait' : 'landscape');
}

export function getAppleSplashMediaQueries(
  screen: AppleSplashScreen,
): { exact: string; compatible: string; widthRatio: string } {
  const orientation = getAppleSplashOrientation(screen);
  const orientationQuery = `(orientation: ${orientation})`;
  const widthQuery = `(device-width: ${screen.width}px)`;
  const ratioQuery = `(-webkit-device-pixel-ratio: ${screen.ratio})`;

  return {
    exact: [
      orientationQuery,
      widthQuery,
      `(device-height: ${screen.height}px)`,
      ratioQuery,
    ].join(' and '),
    compatible: [orientationQuery, widthQuery, ratioQuery].join(' and '),
    widthRatio: [widthQuery, ratioQuery].join(' and '),
  };
}

/**
 * 选择某个方向下像素面积最大的启动图，作为未收录机型、分屏或特殊窗口尺寸的
 * 最后兜底。启动图本身是纯色背景 + 居中图标，允许系统按窗口比例裁剪。
 */
export function getLargestAppleSplashScreen(
  orientation: 'portrait' | 'landscape',
): AppleSplashScreen {
  const candidates = SITE_APPLE_SPLASH_SCREENS.filter(
    (screen) => getAppleSplashOrientation(screen) === orientation,
  );
  const largest = candidates.reduce((best, screen) =>
    screen.width * screen.height * screen.ratio ** 2 >
    best.width * best.height * best.ratio ** 2
      ? screen
      : best,
  );

  return largest;
}
