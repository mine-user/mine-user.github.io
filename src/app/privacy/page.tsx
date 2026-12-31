import type { Metadata } from 'next';
import Link from 'next/link';

import { SITE_AUTHOR_NAME, SITE_NAME, SITE_URL } from '@/config/site';

export const metadata: Metadata = {
  title: '隐私政策',
  description: `${SITE_NAME}的隐私政策：这个站点收集什么、不收集什么，以及你可以怎么退出统计。`,
  // trailingSlash: true，规范地址带尾斜杠；不写斜杠会和 GitHub Pages 的 301 不一致
  alternates: { canonical: '/privacy/' },
};

/**
 * 隐私政策：只描述站点代码里真实存在的行为。
 * 站点是纯静态导出，没有账号体系、没有自建数据库，所以这里能明确写「不收集什么」。
 * 新增第三方脚本或表单字段时必须同步改这一页。
 */
const SECTIONS = [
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
      'Clarity 通过第一方 Cookie（如 _clck、_clsk）区分会话。想了解细节可以阅读 Microsoft 的隐私声明；不想被统计时可以屏蔽 www.clarity.ms，或用浏览器的无痕模式访问，站点功能不受影响。',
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
];

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-[#15161a] px-6 py-12 text-white/80">
      <div className="mx-auto w-full max-w-[46rem]">
        <nav className="mb-8 text-sm">
          <Link href="/" className="text-[#0295e5] hover:underline">
            ← 返回首页
          </Link>
        </nav>

        <h1 className="font-playful text-3xl tracking-wide text-white/90">隐私政策</h1>
        <p className="mt-2 text-sm text-white/45">
          适用于 {SITE_URL}，最近更新：2026-12-31
        </p>

        {SECTIONS.map((section) => (
          <section key={section.title} className="mt-8">
            <h2 className="text-lg font-semibold text-white/85">{section.title}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-sm leading-7 text-white/65">
                {paragraph}
              </p>
            ))}
          </section>
        ))}

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-white/85">联系与变更</h2>
          <p className="mt-3 text-sm leading-7 text-white/65">
            与本政策相关的问题，可以走首页「联系」表单，或在{' '}
            <a
              href="https://github.com/mine-user"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0295e5] hover:underline"
            >
              GitHub
            </a>{' '}
            上开 issue。政策有实质变化时，会更新本页顶部的日期；继续使用本站即视为接受更新后的版本。
          </p>
          <p className="mt-3 text-sm leading-7 text-white/45">
            本站为 {SITE_AUTHOR_NAME} 的个人站点。以上说明对应的是站点代码里真实启用的能力，
            没有启用的追踪、广告或账号体系不会出现在这里。
          </p>
        </section>
      </div>
    </div>
  );
}
