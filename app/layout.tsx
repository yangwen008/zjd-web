export const runtime = 'edge';
export const revalidate = 300;

import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import './globals.css';
import { getHomepageConfig } from '@/lib/data';
import JsonLd from '@/components/seo/JsonLd';
import { orgSchema, websiteSchema } from '@/lib/seo';

// 引入我们新建的路由守卫组件
import ClientShell from '@/components/ClientShell';

export async function generateMetadata(): Promise<Metadata> {
  try {
    const config = await getHomepageConfig();
    return {
      metadataBase: new URL('https://z.zjd.cn'),
      title: {
        default: '全国农村闲置资产盘活与流转平台 - 农村闲置资源流转平台',
        template: '%s - 农村闲置资源流转平台',
      },
      description: config.footer_about || '乡村资产数字化绿色流转中枢。全网多源产权低频提纯，一键交叉碰撞，让技术重归山川。',
      keywords: '农村闲置资源,宅基地流转,农房出租,林地流转,乡村资产,数字交易所',
      verification: {
        other: { 'baidu-site-verification': 'codeva-Cqt2tgiPvC' },
      },
      alternates: {
        canonical: '/',
      },
      icons: {
        icon: '/favicon.ico',
      },
      openGraph: {
        title: '农村闲置资产流转平台 - 农村闲置资源流转平台',
        description: config.footer_about || '乡村资产数字化绿色流转中枢。',
        type: 'website',
        locale: 'zh_CN',
        images: [{ url: 'https://z.zjd.cn/logo.png', width: 512, height: 512 }],
      },
      twitter: {
        card: 'summary_large_image',
        title: '农村闲置资产流转平台 - 农村闲置资源流转平台',
        description: config.footer_about || '乡村资产数字化绿色流转中枢。',
        images: ['https://z.zjd.cn/logo.png'],
      },
    };
  } catch {
    return {
      title: '农村闲置资产流转平台 - 农村闲置资源流转平台',
      description: '乡村资产数字化绿色流转中枢。',
      openGraph: {
        title: '农村闲置资产流转平台 - 农村闲置资源流转平台',
        description: '乡村资产数字化绿色流转中枢。',
        images: [{ url: 'https://z.zjd.cn/logo.png', width: 512, height: 512 }],
      },
    };
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // 【修复点】：使用 `as any` 替代 `as Record<string, any>`，彻底防止复制时尖括号被吞导致 TS 报错！
  const config = await getHomepageConfig().catch(() => ({} as any));

  return (
    <html lang="zh-CN">
      <body className="bg-[#F9F9F8] text-gray-900 antialiased">
        {/* 全站结构化数据：组织机构 + 网站（含站内搜索），不影响页面显示 */}
        <JsonLd data={[orgSchema(), websiteSchema()]} />
        {/* 用 ClientShell 包裹，实现前台/后台的 Navbar 和 Footer 物理隔离 */}
        <ClientShell config={config}>
          {children}
        </ClientShell>
        {/* 百度自动推送 */}
        <Script id="baidu-push" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: `
          var bp = document.createElement('script');
          bp.src = 'https://zz.bdstatic.com/linksubmit/push.js';
          bp.async = true;
          document.body.appendChild(bp);
        `}} />
      </body>
    </html>
  );
}
