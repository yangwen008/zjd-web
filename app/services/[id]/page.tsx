export const runtime = 'edge';
export const revalidate = 3600; // 1小时 ISR 缓存，降低 Worker 调用与 D1 读取

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getProfessionalById, getProfessionalReviews } from '@/lib/data';
import JsonLd from '@/components/seo/JsonLd';
import { buildPageMetadata, breadcrumbSchema } from '@/lib/seo';
import BookingWidget from '@/components/services/BookingWidget';
import BookServiceButton from '@/components/services/BookServiceButton';

interface ServiceItem {
  name: string;
  price: string;
  duration: string;
}

interface Review {
  id: number;
  service_name: string;
  review_rating: number | null;
  review_text: string | null;
  created_at: string;
  user_nickname?: string;
}

const TYPE_LABELS: Record<string, string> = { notary: '公证处', lawyer: '律师', fengshui: '风水师' };
const TYPE_ICONS: Record<string, string> = { notary: '📋', lawyer: '⚖️', fengshui: '🏔️' };

function parseJson<T>(json: string | null, fallback: T): T {
  if (!json) return fallback;
  try { return JSON.parse(json); } catch { return fallback; }
}

// 用 React cache 包装，使 generateMetadata 与页面组件在同一请求内共享查询结果，避免重复读 D1
const getProf = cache(async (id: string) => {
  return await getProfessionalById(id).catch(() => null);
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = await getProf(id);
  if (!data) return { title: '服务商详情 - z.zjd.cn' };
  const typeLabel = TYPE_LABELS[data.prof_type] || '服务商';
  const bioText = (data.bio || '').replace(/<[^>]*>/g, '').slice(0, 80);
  const desc = `${data.name} - ${typeLabel}${data.org_name ? '（' + data.org_name + '）' : ''}，综合评分 ${data.rating.toFixed(1)}，累计服务 ${data.order_count} 次。${bioText}`;
  return buildPageMetadata({
    title: `${data.name} - ${typeLabel}`,
    description: desc,
    path: `/services/${data.id}`,
    keywords: `${data.name},${typeLabel},${data.province || ''}乡村服务,交易保障服务`,
    ogType: 'profile',
  });
}

export default async function ProfessionalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getProf(id);
  if (!data) {
    notFound();
  }

  const reviews = (await getProfessionalReviews(id, 10).catch(() => [])) as unknown as Review[];

  const services = parseJson<ServiceItem[]>(data.services, []);
  const serviceAreas = parseJson<string[]>(data.service_areas, []);

  return (
    <main className="pt-20 pb-16 bg-gray-50 min-h-screen">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <JsonLd data={breadcrumbSchema([
          { name: '首页', path: '/' },
          { name: '交易服务中心', path: '/services' },
          { name: data.name, path: '#' },
        ])} />
        <nav className="text-sm text-gray-400 mb-6">
          <Link href="/" className="hover:text-gray-600">首页</Link>
          <span className="mx-2">/</span>
          <Link href="/services" className="hover:text-gray-600">交易服务中心</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-700">{data.name}</span>
        </nav>

        {/* Header Card */}
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden mb-6">
          <div className="p-6">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 rounded-full bg-brand-green/10 flex items-center justify-center text-3xl flex-shrink-0">
                {TYPE_ICONS[data.prof_type] || '👤'}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h1 className="text-2xl font-bold text-gray-900">{data.name}</h1>
                  {data.verified === 1 && (
                    <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded">平台认证</span>
                  )}
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                    {TYPE_LABELS[data.prof_type]}
                  </span>
                </div>
                {data.org_name && <p className="text-gray-600 mb-1">{data.org_name}</p>}
                {data.qualification && <p className="text-sm text-gray-500">{data.qualification}</p>}
                {data.license_no && <p className="text-sm text-gray-400">执业证号：{data.license_no}</p>}
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-4 gap-4 mt-6 pt-6 border-t border-gray-100">
              <div className="text-center">
                <div className="text-2xl font-bold text-yellow-500">⭐ {data.rating.toFixed(1)}</div>
                <div className="text-xs text-gray-400">综合评分</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-gray-900">{data.review_count}</div>
                <div className="text-xs text-gray-400">用户评价</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-gray-900">{data.order_count}</div>
                <div className="text-xs text-gray-400">服务次数</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-brand-green">
                  {data.price_min && data.price_max ? `¥${data.price_min}-${data.price_max}` : '面议'}
                </div>
                <div className="text-xs text-gray-400">价格范围</div>
              </div>
            </div>
          </div>
        </div>

        {/* Bio */}
        <div className="bg-white rounded-xl border border-gray-100 p-6 mb-6">
          <h2 className="font-bold text-gray-900 mb-3">📝 个人简介</h2>
          <p className="text-gray-600 leading-relaxed">{data.bio || '暂无简介'}</p>
        </div>

        {/* Service Areas */}
        {serviceAreas.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-100 p-6 mb-6">
            <h2 className="font-bold text-gray-900 mb-3">📍 服务区域</h2>
            <div className="flex flex-wrap gap-2">
              {serviceAreas.map((area, i) => (
                <span key={i} className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm">{area}</span>
              ))}
            </div>
          </div>
        )}

        {/* Services */}
        {services.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-100 p-6 mb-6">
            <h2 className="font-bold text-gray-900 mb-4">🛎️ 服务项目</h2>
            <div className="space-y-3">
              {services.map((s, i) => (
                <div key={i} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                  <div>
                    <div className="font-medium text-gray-900">{s.name}</div>
                    <div className="text-sm text-gray-500">预计 {s.duration}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-brand-green">{s.price}</div>
                    <BookServiceButton serviceName={s.name} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reviews */}
        <div className="bg-white rounded-xl border border-gray-100 p-6 mb-6">
          <h2 className="font-bold text-gray-900 mb-4">💬 用户评价 ({data.review_count})</h2>
          {reviews.length > 0 ? (
            <div className="space-y-4">
              {reviews.map(r => (
                <div key={r.id} className="border-b border-gray-50 pb-4 last:border-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-yellow-500">{'⭐'.repeat(r.review_rating || 5)}</span>
                    <span className="text-sm text-gray-500">{r.user_nickname || '匿名用户'}</span>
                    <span className="text-xs text-gray-400">{r.created_at?.slice(0, 10)}</span>
                  </div>
                  <p className="text-sm text-gray-600">{r.review_text || '好评'}</p>
                  <p className="text-xs text-gray-400 mt-1">服务：{r.service_name}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-400 text-center py-8">暂无评价</p>
          )}
        </div>

        {/* 底部预约按钮 + 预约弹窗（客户端交互，提交仍走 /api/professionals/order） */}
        <BookingWidget professionalId={data.id} professionalName={data.name} services={services} />
      </div>
    </main>
  );
}
