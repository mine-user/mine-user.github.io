import type { Metadata, Viewport } from 'next';

import {
  SITE_APPLE_SPLASH_SCREENS,
  getAppleSplashMediaQueries,
  getLargestAppleSplashScreen,
  SITE_AUTHOR_NAME,
  SITE_DESCRIPTION,
  SITE_JOB_TITLE,
  SITE_KEYWORDS,
  SITE_KNOWS_ABOUT,
  SITE_LANG,
  SITE_LOCALE,
  SITE_NAME,
  SITE_PWA,
  SITE_SOCIAL_LINKS,
  SITE_TWITTER_HANDLE,
  SITE_URL,
} from '@/config/site';
import {
  SITE_APPLE_TOUCH_ICONS,
  SITE_FAVICON_PATH,
  SITE_ICON_192_PATH,
  SITE_SOCIAL_IMAGE,
  splashImagePath,
} from '@/config/site/assets';

/** 分享卡片图，1200×630，各平台通用 */
const socialImageBase = {
  ...SITE_SOCIAL_IMAGE,
  alt: `${SITE_NAME} 封面图`,
} as const;

const siteImageUrl = `${SITE_URL}${SITE_ICON_192_PATH}`;

const appleSplashImages = SITE_APPLE_SPLASH_SCREENS.map((screen) => {
  const url = splashImagePath(screen.width * screen.ratio, screen.height * screen.ratio);
  const mediaQueries = getAppleSplashMediaQueries(screen);

  return { url, ...mediaQueries };
});

const appleSplashFallbacks = (['portrait', 'landscape'] as const).map((orientation) => {
  const screen = getLargestAppleSplashScreen(orientation);
  return {
    url: splashImagePath(screen.width * screen.ratio, screen.height * screen.ratio),
    media: `(orientation: ${orientation})`,
  };
});

/**
 * 无 media 的通用启动图放在所有媒体查询之后。iOS 27 安装态若把方向、高度或
 * 像素比查询整体判为不匹配，仍至少使用同色系品牌图，而不是系统白屏。
 */
const appleSplashUniversalUrl = appleSplashFallbacks[0].url;

/**
 * QQ 分享抓取用的 Microdata 标记。
 * OG 标签是主流平台首选，但 QQ/QQ 空间旧抓取链路仍会读 itemprop，保留兜底。
 */
export const qqSharingMeta = {
  name: SITE_NAME,
  image: siteImageUrl,
  description: SITE_DESCRIPTION,
};

export const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      inLanguage: SITE_LANG,
      about: { '@id': `${SITE_URL}/#person` },
      publisher: { '@id': `${SITE_URL}/#person` },
    },
    {
      '@type': 'Person',
      '@id': `${SITE_URL}/#person`,
      name: SITE_AUTHOR_NAME,
      url: SITE_URL,
      image: siteImageUrl,
      description: SITE_DESCRIPTION,
      jobTitle: SITE_JOB_TITLE,
      knowsAbout: [...SITE_KNOWS_ABOUT],
      sameAs: Object.values(SITE_SOCIAL_LINKS).filter(Boolean),
    },
  ],
};

const socialImage = {
  url: `${SITE_URL}${socialImageBase.path}`,
  width: socialImageBase.width,
  height: socialImageBase.height,
  alt: socialImageBase.alt,
  type: socialImageBase.type,
};

const twitterHandle = SITE_TWITTER_HANDLE ? `@${SITE_TWITTER_HANDLE}` : undefined;

export const siteMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_AUTHOR_NAME,
  title: {
    default: SITE_NAME,
    template: `%s | ${SITE_AUTHOR_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [...SITE_KEYWORDS],
  authors: [{ name: SITE_AUTHOR_NAME, url: SITE_URL }],
  creator: SITE_AUTHOR_NAME,
  publisher: SITE_AUTHOR_NAME,
  alternates: {
    canonical: '/',
  },
  icons: {
    // favicon 随图标一起从 src/assets/favicon.ico 静态导入（构建产物带内容哈希，
    // 路径随 SITE_BASE_PATH 输出），这里显式声明以避免依赖 src/app/favicon.ico
    // 文件约定在静态导出下的注入差异。
    icon: SITE_FAVICON_PATH,
    apple: SITE_APPLE_TOUCH_ICONS,
  },
  manifest: '/manifest.webmanifest',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: SITE_LOCALE,
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [socialImage],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [socialImage.url],
    ...(twitterHandle ? { site: twitterHandle, creator: twitterHandle } : {}),
  },
  appleWebApp: {
    capable: true,
    title: SITE_AUTHOR_NAME,
    statusBarStyle: 'black-translucent',
    // 精确查询、iOS 26/27 无高度查询、无方向宽度/像素比查询、方向兜底、
    // 无 media 通用图依次排列；同一图片只做一次构建期映射。
    startupImage: [
      ...appleSplashImages.map(({ url, exact }) => ({ url, media: exact })),
      ...appleSplashImages.map(({ url, compatible }) => ({ url, media: compatible })),
      ...appleSplashImages.map(({ url, widthRatio }) => ({ url, media: widthRatio })),
      ...appleSplashFallbacks,
      appleSplashUniversalUrl,
    ],
  },
  other: {
    // iOS 18 起采用标准属性，旧版系统仍读取 apple- 前缀。
    'apple-mobile-web-app-capable': 'yes',
    'format-detection': 'telephone=no',
  },
};

export const siteViewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // 布局视口铺满屏幕，env(safe-area-inset-*) 才有值；见 src/styles/index.css。
  viewportFit: 'cover',
  colorScheme: 'dark',
  themeColor: SITE_PWA.browserThemeColor,
};
