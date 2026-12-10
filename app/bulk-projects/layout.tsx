import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: {
    default: '乡村大宗资产项目路演与参投招商 - 农村闲置资源流转平台',
    template: '%s - 农村闲置资源流转平台',
  },
  description: '乡村大宗资产项目路演，包含文旅项目、产业园区、整村流转等大额资产。支持参投认购。',
  keywords: '乡村大宗资产,文旅项目路演,整村流转,乡村产业投资',
  alternates: { canonical: '/bulk-projects' },
  openGraph: {
    title: '大宗路演 - 农村闲置资源流转平台',
    description: '乡村大宗资产项目路演，支持参投认购。',
    url: 'https://z.zjd.cn/bulk-projects',
  },
};

export default function BulkProjectsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
