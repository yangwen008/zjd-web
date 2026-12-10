export const runtime = 'edge';
export const revalidate = 3600;

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getAssets, getAssetsCount } from '@/lib/data';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema } from '@/lib/seo';
import RegionAssets from './region-assets';

const PAGE_SIZE = 24;

function safeDecode(value: string): string {
  if (!value) return '';
  try { return decodeURIComponent(value); } catch { return value; }
}

export async function generateMetadata({ params }: { params: Promise<{ province: string; city: string }> }): Promise<Metadata> {
  const { province: rawProvince, city: rawCity } = await params;
  const province = safeDecode(rawProvince);
  const city = safeDecode(rawCity);
  const total = await getAssetsCount({ province, city }).catch(() => 0);

  return {
    title: `${city}农村闲置资产流转_宅基地/农房/林地信息`,
    description: `${province}${city}农村闲置资产流转信息汇总：宅基地、农房、林地等${total}宗资源，面积、价格、年限清晰，支持按最新、价格、热度排序。`,
    keywords: `${city}闲置资产,${city}宅基地流转,${city}农房出租,${city}林地流转,${city}农村资产`,
    alternates: { canonical: `/regions/${encodeURIComponent(province)}/${encodeURIComponent(city)}` },
    // 资产过少时不做索引，避免低质页影响整站
    robots: total < 3 ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: {
      title: `${city}农村闲置资产流转 - 农村闲置资源流转平台`,
      description: `${province}${city}宅基地、农房、林地等闲置资产流转信息。`,
      url: `https://z.zjd.cn/regions/${encodeURIComponent(province)}/${encodeURIComponent(city)}`,
      type: 'website',
      locale: 'zh_CN',
    },
  };
}

export default async function CityRegionPage({ params }: { params: Promise<{ province: string; city: string }> }) {
  const { province: rawProvince, city: rawCity } = await params;
  const province = safeDecode(rawProvince);
  const city = safeDecode(rawCity);
  if (!province || !city) notFound();

  const [assets, total] = await Promise.all([
    getAssets({ province, city, sort: 'newest', page: 1, limit: PAGE_SIZE }).catch(() => []),
    getAssetsCount({ province, city }).catch(() => 0),
  ]);

  return (
    <main className="pt-20 pb-16 bg-gray-50 min-h-screen">
      <JsonLd data={breadcrumbSchema([
        { name: '首页', path: '/' },
        { name: '热点寻源榜', path: '/regions' },
        { name: `${city}资产流转`, path: `/regions/${encodeURIComponent(province)}/${encodeURIComponent(city)}` },
      ])} />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <nav className="text-sm text-gray-400 mb-6">
          <Link href="/" className="hover:text-gray-600">首页</Link>
          <span className="mx-2">/</span>
          <Link href="/regions" className="hover:text-gray-600">热点寻源榜</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-700">{city}</span>
        </nav>

        <div className="mb-8">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
            {city}农村闲置资产流转
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            共 <strong className="text-gray-700">{total}</strong> 宗{province}{city}闲置资产，涵盖宅基地、农房、林地、耕地等类型。
          </p>
        </div>

        <RegionAssets
          province={province}
          city={city}
          initialAssets={assets}
          initialTotal={total}
          pageSize={PAGE_SIZE}
        />
      </div>
    </main>
  );
}
