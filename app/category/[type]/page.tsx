export const runtime = 'edge';
export const revalidate = 300;

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getAssets, getAssetsCount } from '@/lib/data';
import { ASSET_TYPES } from '@/lib/asset-config';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema } from '@/lib/seo';
import CategoryAssets from './category-assets';

const PAGE_SIZE = 24;

// 农房类目同时包含历史遗留的宅基地资产
const TYPE_EXTRA: Record<string, string[]> = { '农房': ['宅基地'] };

function safeDecode(value: string): string {
  if (!value) return '';
  try { return decodeURIComponent(value); } catch { return value; }
}

function typeFilter(type: string): string {
  return [type].concat(TYPE_EXTRA[type] || []).join(',');
}

export async function generateMetadata({ params }: { params: Promise<{ type: string }> }): Promise<Metadata> {
  const type = safeDecode((await params).type);
  const def = ASSET_TYPES.find((t) => t.value === type);
  if (!def) return { title: '资产分类', robots: { index: false, follow: true } };

  const total = await getAssetsCount({ asset_type: typeFilter(type) }).catch(() => 0);
  return {
    title: `全国农村闲置${type}流转_${type}出租与盘活信息`,
    description: `全国${type}流转信息汇总：面积、价格、年限、权证清晰展示，支持按最新、价格、热度排序，快速找到合适的乡村${type}资产。`,
    keywords: `${type}流转,${type}出租,闲置${type},农村${type},${type}盘活`,
    alternates: { canonical: `/category/${encodeURIComponent(type)}` },
    // 资产过少时不做索引，避免低质页影响整站
    robots: total < 3 ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: {
      title: `全国农村闲置${type}流转_${type}出租与盘活信息 - 农村闲置资源流转平台`,
      description: `全国${type}流转信息汇总，面积、价格、年限一目了然。`,
      url: `https://z.zjd.cn/category/${encodeURIComponent(type)}`,
      type: 'website',
      locale: 'zh_CN',
    },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ type: string }> }) {
  const type = safeDecode((await params).type);
  const def = ASSET_TYPES.find((t) => t.value === type);
  if (!def) notFound();

  const filter = typeFilter(type);
  const [assets, total] = await Promise.all([
    getAssets({ asset_type: filter, sort: 'newest', page: 1, limit: PAGE_SIZE }).catch(() => []),
    getAssetsCount({ asset_type: filter }).catch(() => 0),
  ]);

  return (
    <main className="pt-20 pb-16 bg-gray-50 min-h-screen">
      <JsonLd data={breadcrumbSchema([
        { name: '首页', path: '/' },
        { name: `${type}流转`, path: `/category/${encodeURIComponent(type)}` },
      ])} />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <nav className="text-sm text-gray-400 mb-6">
          <Link href="/" className="hover:text-gray-600">首页</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-700">{type}流转</span>
        </nav>

        <div className="mb-6">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 flex items-center gap-3">
            <span>{def.icon}</span>
            <span>全国{type}流转</span>
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            共 <strong className="text-gray-700">{total}</strong> 宗闲置{type}资产，支持流转、出租与合作，面积与价格信息清晰。
          </p>
        </div>

        {/* 类目切换 */}
        <div className="flex flex-wrap gap-2 mb-8">
          {ASSET_TYPES.map((t) => (
            <Link
              key={t.value}
              href={`/category/${encodeURIComponent(t.value)}`}
              className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                t.value === type
                  ? 'bg-brand-green text-white border-brand-green'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-brand-green hover:text-brand-green'
              }`}
            >
              {t.icon} {t.value}
            </Link>
          ))}
        </div>

        <CategoryAssets
          type={type}
          initialAssets={assets}
          initialTotal={total}
          pageSize={PAGE_SIZE}
        />
      </div>
    </main>
  );
}
