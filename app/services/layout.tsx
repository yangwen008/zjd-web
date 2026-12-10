import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: {
    default: '乡村资产交易服务_公证·律师·勘察 - 农村闲置资源流转平台',
    template: '%s - 农村闲置资源流转平台',
  },
  description: '汇聚公证处、律师、风水师等乡村资产交易服务商，提供产权公证、合同审核、实地勘察等专业服务，保障乡村资产流转交易安全。',
  keywords: '乡村资产服务,公证处,乡村律师,产权公证,交易保障服务',
  alternates: { canonical: '/services' },
  openGraph: {
    title: '交易服务中心 - 农村闲置资源流转平台',
    description: '乡村资产交易服务商：公证、法律、实地勘察一站式服务。',
    url: 'https://z.zjd.cn/services',
  },
};

export default function ServicesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
