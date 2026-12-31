import { randomBytes } from 'node:crypto';
import { withSerwist } from '@serwist/turbopack';
import type { NextConfig } from 'next';

// Next 16 默认拦截跨域 dev 请求；预览沙箱的代理域名通过 .env.local 注入，
// 避免把环境专属主机名写进仓库。
const allowedDevOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// —— 部署形态：只有 GitHub Pages 静态托管一种 ——
// GitHub Pages 只能托管静态文件，所以整站固定 output: 'export'，构建产物就是
// 一批 HTML + 静态资源（无服务端运行时、无 API 路由、无中间件、无响应头）。
// 自定义域名 www.zhang-wentao.tech 配在 Settings → Pages，仓库内没有 CNAME 文件
// （那是旧的分支部署形态才会生成的文件）。
// 正式地址无 /<repo>/ 前缀，CI 注入 NEXT_PUBLIC_BASE_PATH=''；该变量仍可显式
// 覆盖（客户端 bundle 内联用，如临时验证子路径部署）。
const basePath = process.env.NEXT_PUBLIC_BASE_PATH
  ?? (process.env.GITHUB_REPOSITORY
    ? `/${process.env.GITHUB_REPOSITORY.split('/')[1]!}`
    : '');

// 软刷新走 router.refresh()，只换 RSC 数据，不会重新加载客户端 JS bundle。
// Next.js 会在 RSC 响应里比对 buildId，不一致才降级为 MPA 导航去取新 bundle；
// 因此每次构建都要写入新的 .next/BUILD_ID。BUILD_ID 环境变量可显式指定，
// 便于 CI 用提交号作为版本标识。
const generateBuildId = async () =>
  process.env.BUILD_ID ?? `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}`;

const nextConfig: NextConfig = {
  // 静态导出：Pages 无服务端路由重写，trailingSlash 让 /xxx/ 落到 xxx/index.html
  output: 'export',
  trailingSlash: true,
  basePath: basePath || undefined,
  reactStrictMode: true,
  generateBuildId,
  // 构建年份打进产物：页脚版权的年份是构建期写进 HTML 的，客户端首次渲染必须
  // 得到同一个值才不会触发 React #418（跨年后服务端文本与客户端文本不一致）。
  // 构建期注入后，客户端挂载后再用真实当前年覆盖。
  env: {
    NEXT_PUBLIC_BUILD_YEAR: process.env.NEXT_PUBLIC_BUILD_YEAR ?? String(new Date().getFullYear()),
  },
  // 不输出浏览器 source map：避免源码经边缘网络公开，同时减小部署产物与上传体积
  productionBrowserSourceMaps: false,
  devIndicators: false,
  // 隐藏 X-Powered-By，减少无谓的响应头
  poweredByHeader: false,
  allowedDevOrigins,
  turbopack: {
    root: __dirname,
    rules: {
      // 首帧脚本、字体与 Live2D 资源都以 ?url 引入，由 Turbopack 输出成带内容哈希的资源。
      // 注意：服务端模块里的 ?url 结果是 /server/assets/<name>（编译产物内部路径，直接请求 404），
      // 要消费它的地方需归一成 /_next/static/media/<name>，见 src/app/browser-unsupported.html/route.ts。
      '*': {
        condition: {
          path: /src\/(?:assets\/fonts|scripts|vendor\/live2d\/assets)\//,
          query: '?url',
        },
        type: 'asset',
      },
    },
  },
  images: {
    // 静态托管没有图片优化服务，本地 WebP 资源直接原样输出
    unoptimized: true,
    // Next.js 16 起必须显式声明用到的 quality。
    qualities: [80],
    deviceSizes: [448, 640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    remotePatterns: [],
  },
  // 静态托管无法下发响应头：安全头（含 CSP）统一由 layout.tsx 的
  // <meta http-equiv> 下发，见 src/lib/csp.ts。裸域补 www 交给 DNS / 托管平台配置，
  // 浏览器版本检查由首帧脚本 src/scripts/browser-check.js 完成。
};

// 把 esbuild 声明为 serverExternalPackages，确保 Serwist 在 Next 的服务端构建中
// 能动态加载原生 esbuild 来编译 app/sw.ts。
export default withSerwist(nextConfig);
