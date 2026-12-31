import type { Metadata, Viewport } from 'next';

import {
  SITE_ALUMNI,
  SITE_APPLE_SPLASH_SCREENS,
  SITE_AUTHOR_ALTERNATE_NAMES,
  SITE_AUTHOR_NAME,
  SITE_BING_SITE_VERIFICATION,
  SITE_DESCRIPTION,
  SITE_GOOGLE_SITE_VERIFICATION,
  SITE_JOB_TITLE,
  SITE_JOB_TITLE_EN,
  SITE_KEYWORDS,
  SITE_KNOWS_ABOUT,
  SITE_LANG,
  SITE_LOCALE,
  SITE_NAME,
  SITE_ORGANIZATION,
  SITE_PWA,
  SITE_SEO_TITLE,
  SITE_SOCIAL_LINKS,
  SITE_TWITTER_HANDLE,
  SITE_URL,
} from '@/config/site';
import { SITE_CONTENT_CREATED_AT, SITE_CONTENT_UPDATED_AT } from '@/lib/site-dates';
import {
  SITE_APPLE_TOUCH_ICONS,
  SITE_ROOT_ICON_PATHS,
  SITE_SOCIAL_IMAGE,
  splashImagePath,
} from '@/config/site/assets';

/** 分享卡片图，1200×630，各平台通用 */
const socialImageBase = {
  ...SITE_SOCIAL_IMAGE,
  alt: `${SITE_NAME} 封面图`,
} as const;

// 搜索结果里站点的代表性方图（Bing 结果的右侧缩略图取的通常是这一张）：
// 用 512 方图，地址固定，便于引擎与社交抓取方长期缓存。
const siteImageUrl = `${SITE_URL}${SITE_ROOT_ICON_PATHS.icon512}`;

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
      // 机器可读日期：内容抽取类工具（含 AI 搜索）据此判断新鲜度。
      // 取值来自构建期的 git 提交时间，见 src/lib/site-dates.ts。
      dateModified: SITE_CONTENT_UPDATED_AT,
    },
    {
      '@type': 'ProfilePage',
      '@id': `${SITE_URL}/#profile-page`,
      url: SITE_URL,
      name: `${SITE_NAME} - ${SITE_AUTHOR_NAME}`,
      inLanguage: SITE_LANG,
      mainEntity: { '@id': `${SITE_URL}/#person` },
      datePublished: SITE_CONTENT_CREATED_AT,
      dateModified: SITE_CONTENT_UPDATED_AT,
    },
    {
      '@type': 'Person',
      '@id': `${SITE_URL}/#person`,
      name: SITE_AUTHOR_NAME,
      ...(SITE_AUTHOR_ALTERNATE_NAMES.length > 0
        ? { alternateName: [...SITE_AUTHOR_ALTERNATE_NAMES] }
        : {}),
      url: SITE_URL,
      mainEntityOfPage: SITE_URL,
      image: siteImageUrl,
      description: SITE_DESCRIPTION,
      jobTitle: [SITE_JOB_TITLE, SITE_JOB_TITLE_EN],
      knowsAbout: [...SITE_KNOWS_ABOUT],
      ...(SITE_ORGANIZATION.name
        ? {
            worksFor: {
              '@type': 'Organization',
              name: SITE_ORGANIZATION.name,
              ...(SITE_ORGANIZATION.url ? { url: SITE_ORGANIZATION.url } : {}),
            },
          }
        : {}),
      ...(SITE_ALUMNI.name
        ? {
            alumniOf: {
              '@type': 'EducationalOrganization',
              name: SITE_ALUMNI.name,
              ...(SITE_ALUMNI.url ? { url: SITE_ALUMNI.url } : {}),
            },
          }
        : {}),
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
    default: SITE_SEO_TITLE,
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
    // 对外暴露的图标一律走 public/ 下的固定文件名（见 SITE_ROOT_ICON_PATHS）：
    // Bing 只认域名根的 /favicon.ico，且搜索引擎对图标 URL 缓存很久，
    // 带内容哈希的构建产物路径每次发版都变，会导致图标长期不显示。
    icon: [
      { url: SITE_ROOT_ICON_PATHS.favicon, sizes: '16x16 32x32 48x48', type: 'image/x-icon' },
      { url: SITE_ROOT_ICON_PATHS.icon192, sizes: '192x192', type: 'image/png' },
      { url: SITE_ROOT_ICON_PATHS.icon512, sizes: '512x512', type: 'image/png' },
    ],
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
    title: SITE_SEO_TITLE,
    description: SITE_DESCRIPTION,
    images: [socialImage],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_SEO_TITLE,
    description: SITE_DESCRIPTION,
    images: [socialImage.url],
    ...(twitterHandle ? { site: twitterHandle, creator: twitterHandle } : {}),
  },
  appleWebApp: {
    capable: true,
    title: SITE_AUTHOR_NAME,
    statusBarStyle: 'black-translucent',
    startupImage: SITE_APPLE_SPLASH_SCREENS.map(({ width, height, ratio, ...screen }) => ({
      // 启动图随源码进入构建产物，URL 带内容哈希，由 splashImagePath 统一取值。
      url: splashImagePath(width * ratio, height * ratio),
      media: [
        'orientation' in screen ? `(orientation: ${screen.orientation})` : null,
        `(device-width: ${width}px)`,
        `(-webkit-device-pixel-ratio: ${ratio})`,
      ]
        .filter(Boolean)
        .join(' and '),
    })),
  },
  other: {
    // iOS 18 起采用标准属性，旧版系统仍读取 apple- 前缀。
    'apple-mobile-web-app-capable': 'yes',
    'format-detection': 'telephone=no',
    ...(SITE_GOOGLE_SITE_VERIFICATION
      ? { 'google-site-verification': SITE_GOOGLE_SITE_VERIFICATION }
      : {}),
    ...(SITE_BING_SITE_VERIFICATION
      ? { 'msvalidate.01': SITE_BING_SITE_VERIFICATION }
      : {}),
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
