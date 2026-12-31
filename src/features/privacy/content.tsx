import React from 'react';

import { SITE_AUTHOR_NAME, SITE_URL } from '@/config/site';

/** 政策正文的更新时间：内容有实质变化时同步改这里（页面与弹窗共用） */
export const PRIVACY_UPDATED_AT = '2027-01-01';

/**
 * 隐私政策：只描述站点代码里真实存在的行为。
 * 站点是纯静态导出，没有账号体系、没有自建数据库，所以这里能明确写「不收集什么」。
 * 新增第三方脚本或表单字段时必须同步改这一段。
 *
 * 只有首页弹窗在用这份数据（站点没有独立的隐私政策页面）。
 */
export const PRIVACY_SECTIONS = [
  {
    title: '一句话概括',
    body: [
      '这是一个纯静态的个人主页，没有注册登录，没有自建的服务端数据库，也不做广告投放与用户画像。除你主动通过「联系」提交的内容外，站点不会要求你提供姓名、手机号等身份信息。',
    ],
  },
  {
    title: '自动收集的技术信息',
    body: [
      '站点使用 Microsoft Clarity 做匿名化的使用统计：页面浏览、点击位置热图、会话回放（会对输入内容做遮蔽处理），以及设备类型、浏览器、屏幕尺寸、大致地区这类技术信息。目的是判断哪些内容真的有用、哪里点击失败。',
      'Clarity 会在本站域名下写第一方 Cookie（_clck、_clsk）区分会话；同时它的脚本会在 www.clarity.ms 域名下写几个第三方 Cookie（CLID、ANONCHK、MR、MUID、SM），其中 MUID 是微软站点通用的浏览器标识，ANONCHK 恒为 0。站点自身不写任何第三方 Cookie。想了解细节可以阅读 Microsoft 的隐私声明；不想被统计时可以屏蔽 www.clarity.ms，或用浏览器的无痕模式访问，站点功能不受影响。',
    ],
  },
  {
    title: '你主动提交的内容',
    body: [
      '首页「联系」表单会让你填写称呼、邮箱与留言内容。这些内容经由飞书（Feishu）机器人 Webhook 直接转发给站长，只用于回复你的这一次联系，不会用于营销推送，也不会卖给第三方。',
      '请不要在留言里发送身份证号、银行卡号、密码等敏感信息；这个渠道不适合传输这类数据。',
    ],
  },
  {
    title: '存在你浏览器里的数据',
    body: [
      '音乐胶囊会把曲目序号与播放模式存在 localStorage（键名 site-music-index、site-music-mode），只为了下次打开时保持你的选择，这些数据不会上传到任何服务器。',
      '站点注册了 Service Worker 用于离线兜底，会在浏览器缓存中保存页面与静态资源副本，可通过清除站点数据删除。',
    ],
  },
  {
    title: '第三方请求与访问日志',
    body: [
      '页面会向第三方请求静态资源，例如来自 Jamendo 的音乐封面与音频、来自 CDN 的字体。这些请求会让对方看到你的 IP 与浏览器标识。',
      '站点托管在 GitHub Pages，前置腾讯云 EdgeOne 边缘节点。它们作为基础设施会记录访问日志（IP、时间、请求路径、User-Agent），用于安全防护、故障排查与计费，站长不把这些日志用于识别个人。',
    ],
  },
  {
    title: '数据保留与安全',
    body: [
      '站点自身不保存用户数据；Clarity 的统计数据保留周期由 Microsoft 决定，留言内容保留到处理完你的问题为止。全站强制 HTTPS，密码类信息本站从不收集，因此也不存在「密码泄露」这一风险面。',
    ],
  },
  {
    title: '你的选择',
    body: [
      '你可以随时清除本站的 Cookie 与本地存储、屏蔽第三方统计脚本，或通过下方联系方式要求删除你曾提交的留言内容。本站不面向儿童设计，也不会有意收集儿童的个人信息。',
    ],
  },
] as const;

/** 最后一节不在 PRIVACY_SECTIONS 里，单独追加在正文末尾 */
const CONTACT_SECTION_TITLE = '联系与变更';

/** 每节的锚点 id：宽屏左侧目录点击后用它定位 */
export const privacySectionId = (index: number) => `privacy-section-${index}`;

/** 宽屏左侧目录用的章节名，与正文顺序一一对应 */
export const PRIVACY_SECTION_TITLES: readonly string[] = [
  ...PRIVACY_SECTIONS.map((section) => section.title),
  CONTACT_SECTION_TITLE,
];

const HEADING_TAGS = { h2: 'h2', h3: 'h3' } as const;

type IPrivacySectionsProps = {
  /** 弹窗里降一级用 h3（弹窗标题本身占 h2 语义位） */
  headingAs?: keyof typeof HEADING_TAGS;
  className?: string;
};

/**
 * 政策正文（标题 + 段落 + 联系与变更）。
 * 纯展示、无 hooks，弹窗里直接渲染。
 */
export const PrivacySections: React.FC<IPrivacySectionsProps> = ({
  headingAs = 'h3',
  className,
}) => {
  const Heading = HEADING_TAGS[headingAs];

  const sectionClass = 'border-t border-white/[0.07] pt-4 mt-4 first:mt-0 first:border-t-0 first:pt-0';
  const titleClass = 'flex items-center gap-2 text-sm font-semibold tracking-wide text-white/90';
  const paragraphClass = 'mt-2 text-[13px] leading-[1.85] text-white/60';
  const noteClass = 'mt-2 text-[12px] leading-[1.8] text-white/40';
  const linkClass =
    'text-[#64c6f4] underline decoration-[#64c6f4]/30 underline-offset-2 hover:decoration-[#64c6f4]/70';

  /** 标题前那道渐变短竖条：纯装饰，读屏跳过 */
  const titleAccent = (
    <span
      aria-hidden
      className="h-3.5 w-[3px] shrink-0 rounded-full bg-gradient-to-b from-[#64c6f4] to-[#0295e5]"
    />
  );

  return (
    <div className={className}>
      {PRIVACY_SECTIONS.map((section, index) => (
        <section
          key={section.title}
          id={privacySectionId(index)}
          data-privacy-section={index}
          className={sectionClass}
        >
          <Heading className={titleClass}>
            {titleAccent}
            {section.title}
          </Heading>
          {section.body.map((paragraph) => (
            <p key={paragraph} className={paragraphClass}>
              {paragraph}
            </p>
          ))}
        </section>
      ))}

      <section
        id={privacySectionId(PRIVACY_SECTIONS.length)}
        data-privacy-section={PRIVACY_SECTIONS.length}
        className={sectionClass}
      >
        <Heading className={titleClass}>
          {titleAccent}
          {CONTACT_SECTION_TITLE}
        </Heading>
        <p className={paragraphClass}>
          与本政策相关的问题，可以走首页「联系」表单，或在{' '}
          <a href="https://github.com/mine-user" target="_blank" rel="noopener noreferrer" className={linkClass}>
            GitHub
          </a>{' '}
          上开 issue。政策有实质变化时，会更新本页顶部的日期；继续使用本站即视为接受更新后的版本。
        </p>
        <p className={noteClass}>
          本站为 {SITE_AUTHOR_NAME} 的个人站点，适用于 {SITE_URL}。以上说明对应的是站点代码里真实启用的能力，
          没有启用的追踪、广告或账号体系不会出现在这里。
        </p>
      </section>
    </div>
  );
};
