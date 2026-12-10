'use client';

import { useCallback, useState } from 'react';
import AssetCard from '@/components/shared/AssetCard';
import { getFirstImage } from '@/lib/image-compress';
import { formatAssetPrice } from '@/lib/asset-config';

interface AssetItem {
  id: number;
  title: string;
  location: string | null;
  area_mu: number | null;
  price_year: number | null;
  price_unit?: string | null;
  price_total?: number | null;
  asset_type: string | null;
  source_type: string;
  views: number;
  images: string | null;
  certification: string;
  source_site?: string | null;
  publisher_role?: string | null;
}

const GRADIENTS = [
  'from-emerald-800 to-emerald-600',
  'from-teal-800 to-teal-600',
  'from-cyan-800 to-cyan-600',
  'from-green-800 to-green-600',
  'from-lime-800 to-lime-600',
  'from-stone-800 to-stone-600',
];

const SOURCE_BADGES: Record<string, string> = { official: '官方', village: '村委', ugc: '个人' };

const SORTS = [
  { key: 'newest', label: '最新' },
  { key: 'views', label: '最热' },
  { key: 'price', label: '价格从低到高' },
];

interface Props {
  type: string;
  initialAssets: AssetItem[];
  initialTotal: number;
  pageSize: number;
}

export default function CategoryAssets({ type, initialAssets, initialTotal, pageSize }: Props) {
  const [assets, setAssets] = useState<AssetItem[]>(initialAssets);
  const [total, setTotal] = useState(initialTotal);
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const fetchPage = useCallback(async (targetPage: number, targetSort: string) => {
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams({
        asset_type: type === '农房' ? '农房,宅基地' : type,
        sort: targetSort,
        page: String(targetPage),
        limit: String(pageSize),
      });
      const res = await fetch(`/api/assets?${params.toString()}`);
      const data: any = await res.json();
      if (!res.ok || !data.success) throw new Error();
      const list: AssetItem[] = data.data || [];
      setAssets((prev) => (targetPage === 1 ? list : prev.concat(list)));
      setTotal(data.pagination?.total || 0);
      setPage(targetPage);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [type, pageSize]);

  const changeSort = (key: string) => {
    if (loading || key === sort) return;
    setSort(key);
    fetchPage(1, key);
  };

  const loadMore = () => {
    if (loading) return;
    fetchPage(page + 1, sort);
  };

  return (
    <>
      <div className="mb-6 flex items-center justify-between">
        <div className="text-sm text-gray-400">
          共 <strong className="text-gray-700">{total}</strong> 宗资产
        </div>
        <div className="flex gap-2">
          {SORTS.map((s) => (
            <button
              key={s.key}
              onClick={() => changeSort(s.key)}
              className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${
                sort === s.key
                  ? 'bg-brand-green text-white border-brand-green'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-brand-green'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {assets.length === 0 && !loading ? (
        <div className="bg-white rounded-2xl border border-gray-100 py-20 text-center text-gray-400">
          <div className="text-3xl mb-3">🗂️</div>
          <p>暂无该类型资产</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {assets.map((asset, i) => (
            <AssetCard
              key={`${asset.id}-${i}`}
              rank={i + 1}
              title={asset.title}
              subtitle={asset.location || asset.asset_type || ''}
              views={asset.views}
              price={formatAssetPrice(asset.price_year, asset.price_unit, asset.price_total)}
              gradient={GRADIENTS[i % GRADIENTS.length]}
              imageUrl={getFirstImage(asset.images)}
              badge={asset.source_site ? '第三方' : asset.publisher_role === 'project_publisher' ? '交易所' : SOURCE_BADGES[asset.source_type]}
              certification={asset.certification}
              href={`/asset/${asset.id}`}
            />
          ))}
        </div>
      )}

      {error && <p className="mt-6 text-center text-sm text-red-500">加载失败，请稍后重试</p>}

      {assets.length > 0 && assets.length < total && (
        <div className="mt-8 text-center">
          <button
            onClick={loadMore}
            disabled={loading}
            className="px-8 py-2.5 rounded-lg bg-brand-green text-white text-sm font-medium disabled:opacity-50"
          >
            {loading ? '加载中...' : '加载更多'}
          </button>
        </div>
      )}
    </>
  );
}
