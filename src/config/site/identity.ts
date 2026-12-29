/**
 * 站点身份：域名、语言、文案、备案与社交链接。
 * 只放公开信息；站点没有服务端运行时，也就不存在需要藏起来的密钥。
 */

/** 站点正式地址：必须带协议、带 www */
export const SITE_URL = 'https://www.zhang-wentao.tech';

/** `<html lang>` 与 sitemap 的 languageAlternate */
export const SITE_LANG = 'zh-CN';
/** Open Graph 使用的 locale（下划线格式） */
export const SITE_LOCALE = 'zh_CN';

/** 浏览器标签页标题、结构化数据 name */
export const SITE_NAME = '张文涛 · 个人主页';
/** 首页 SEO 标题：以品牌主标题开头，并补充页面主题与关键词，避免标题过短。 */
export const SITE_SEO_TITLE = '张文涛 · 个人主页｜全栈开发、开源项目与技术实践';
/** meta description 与 manifest description */
export const SITE_DESCRIPTION = '张文涛的个人主页，分享全栈开发、开源项目与技术实践。';
/** meta keywords */
export const SITE_KEYWORDS = ['张文涛', '个人主页', '全栈开发', '开源项目', 'Web 开发'];
/** 首页副标题签名（打字机文案） */
export const SITE_SIGNATURE = '分享 · 开源 · 实践';

/** 结构化数据与页脚使用的真实姓名 */
export const SITE_AUTHOR_NAME = '张文涛';
/** 英文名、曾用名或搜索别名；没有可靠来源时留空数组 */
export const SITE_AUTHOR_ALTERNATE_NAMES = ['Wentao Zhang'] as const;
export const SITE_JOB_TITLE = '全栈开发者';
/** 页脚英文职称 */
export const SITE_JOB_TITLE_EN = 'Full Stack Developer';
/** 现职机构；未确认前保持为空，避免结构化数据与真实经历不一致 */
export const SITE_ORGANIZATION = {
  name: '',
  url: '',
} as const;
/** 教育经历；未确认前保持为空 */
export const SITE_ALUMNI = {
  name: '',
  url: '',
} as const;
/** JSON-LD knowsAbout */
export const SITE_KNOWS_ABOUT = ['全栈开发', '开源项目', 'Web 开发'] as const;

/** ICP 备案号。留空则页脚不渲染备案区块 */
export const ICP_NUMBER = '晋ICP备2026019630号';
/** 备案号查询页 */
export const ICP_LINK = 'https://beian.miit.gov.cn/';

/** 版权起始年份 */
export const SITE_COPYRIGHT_START = 2016;

/** 社交链接，留空时对应入口不跳转 */
export const SITE_SOCIAL_LINKS = {
  blog: '',
  github: 'https://github.com/mine-user',
} as const;
