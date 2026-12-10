import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: {
    default: '乡村资产合伙人与经纪人名册_带看评估 - 农村闲置资源流转平台',
    template: '%s - 农村闲置资源流转平台',
  },
  description: '全国乡村资产合伙人名册，金牌合伙人提供专业带看、评估、撮合服务。按省份筛选本地合伙人。',
  keywords: '乡村资产合伙人,农房经纪人,宅基地中介,乡村资产代理',
  alternates: { canonical: '/brokers' },
  openGraph: {
    title: '合伙人名册 - 农村闲置资源流转平台',
    description: '全国乡村资产合伙人名册，专业带看评估服务。',
    url: 'https://z.zjd.cn/brokers',
  },
};

export default function BrokersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
