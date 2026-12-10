import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '智能匹配乡村闲置资产_一句话找地',
  description: '用一句话描述需求，智能匹配全国乡村闲置资源，支持宅基地、农房、林地、耕地等类型，快速找到符合预算与面积的资产。',
  keywords: '智能找地,乡村资产匹配,宅基地智能搜索,农房智能匹配,AI找地',
  alternates: { canonical: '/smart-search' },
  openGraph: {
    title: '智能找地 - 农村闲置资源流转平台',
    description: '一句话描述需求，智能匹配全国乡村闲置资源。',
    url: 'https://z.zjd.cn/smart-search',
  },
};

export default function SmartSearchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
