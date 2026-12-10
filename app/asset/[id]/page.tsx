export const runtime = 'edge';
export const revalidate = 60; // 1分钟缓存

import type { Metadata } from 'next';
import { getAssetById, getAssets, getHomepageConfig, incrementViews, getProfessionalsForAsset, type Professional } from '@/lib/data';
import { formatAssetArea, formatAssetPrice } from '@/lib/asset-config';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import MediaGallery from './media-gallery';
import ContactCard from '@/components/shared/ContactCard';
import BookingButton from '@/components/shared/BookingButton';
import ShareButton from '@/components/shared/ShareButton';
import InvestCard from '@/components/shared/InvestCard';
import FavoriteButton from '@/components/shared/FavoriteButton';

function shareSummary(asset: any): string {
  const area = formatAssetArea(asset?.area_mu, asset?.area_unit);
  const price = formatAssetPrice(asset?.price_year, asset?.price_unit, asset?.price_total);
  const lease = asset?.lease_years ? `${asset.lease_years}年` : '';
  const parts = [asset?.province, asset?.city].filter(Boolean);
  return [parts.join('·'), area, lease, price].filter(Boolean).join(' · ');
}

// 动态 OG 元数据 - 微信分享抓取用
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const asset = await getAssetById(id).catch(() => null);
  if (!asset) return { title: '资产详情' };

  const siteUrl = 'https://z.zjd.cn';

  // OG 图片：只用 R2 图片或 logo，外链图片微信爬虫无法访问
  let imageUrl = `${siteUrl}/logo-share.jpg`;
  if (asset.images) {
    try {
      const arr = JSON.parse(asset.images);
      if (Array.isArray(arr) && arr.length > 0) {
        const first = arr[0];
        const rawUrl = typeof first === 'object' ? (first.url || first.thumb || '') : first;
        if (rawUrl && rawUrl.startsWith('/api/images/')) {
          // R2 本地图片，微信爬虫可访问
          imageUrl = `${siteUrl}${rawUrl}`;
        }
        // 外链图片（Unsplash等）跳过，微信爬虫无法访问，用 logo 兜底
      }
    } catch {}
  }

  const baseDesc = asset.description
    ? asset.description.replace(/<[^>]*>/g, '').substring(0, 60)
    : '';
  const summary = shareSummary(asset);
  const desc = [baseDesc, summary].filter(Boolean).join(' | ') || asset.title;

  // SEO 标题：地域 + 用户标题 + 类型/面积 + 动作；页面 H1 仍使用用户原标题
  const seoRegion = asset.city || asset.province || '';
  const seoArea = formatAssetArea(asset.area_mu, asset.area_unit);
  const seoTail = [asset.asset_type || '', seoArea].filter(Boolean).join('');
  let seoTitle = [seoRegion, asset.title].filter(Boolean).join('·');
  if (seoTail && seoTitle.length + seoTail.length <= 24) {
    seoTitle = `${seoTitle}_${seoTail}流转`;
  } else if (seoTitle.length > 30) {
    seoTitle = asset.title;
  }

  return {
    title: seoTitle,
    description: desc,
    alternates: { canonical: `/asset/${asset.id}` },
    openGraph: {
      title: asset.title,
      description: desc,
      url: `${siteUrl}/asset/${asset.id}`,
      images: [{ url: imageUrl, width: 800, height: 600 }],
      type: 'website',
      locale: 'zh_CN',
    },
    other: {
      'itemprop:name': asset.title,
      'itemprop:description': desc,
      'itemprop:image': imageUrl,
    },
    twitter: {
      card: 'summary_large_image',
      title: asset.title,
      description: desc,
      images: [imageUrl],
    },
  };
}

export default async function AssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [asset, config] = await Promise.all([
    getAssetById(id).catch(() => null),
    getHomepageConfig().catch(() => ({})),
  ]);

  if (!asset) {
    notFound();
  }

  // 增加浏览量（异步，不阻塞渲染）
  incrementViews(asset.id).catch(() => {});

  // 获取相似推荐
  const similar = await getAssets({
    province: asset.province || undefined,
    limit: 3,
  }).catch(() => []);
  const similarFiltered = similar.filter((a) => a.id !== asset.id).slice(0, 3);

  // 获取交易保障服务商（同城市/省份的公证处、律师、风水师）
  const professionals = await getProfessionalsForAsset(
    asset.province || '',
    asset.city || null,
    1
  ).catch(() => ({ notary: [] as Professional[], lawyer: [] as Professional[], fengshui: [] as Professional[] }));

  // 解析图片列表（兼容 {url,thumb} 新格式和纯字符串旧格式）
  let imageUrls: string[] = [];
  try {
    if (asset.images) {
      const parsed = JSON.parse(asset.images);
      if (Array.isArray(parsed)) {
        imageUrls = parsed.map((item: any) => {
          if (typeof item === 'string') return item;
          if (typeof item === 'object' && item) return item.url || item.thumb || '';
          return '';
        }).filter(Boolean);
      }
    }
  } catch {}

  // 解析基建信息：没有真实填报时显示待核实，避免用默认值冒充资产真实信息
  let infraItems = [
    { icon: '📌', label: '基建配套', status: '待发布方补充/核实' },
  ];
  let envItems = [
    { label: '环境指标', value: '待发布方补充/核实', icon: '🌿' },
  ];

  // 从 infra_details JSON 覆盖
  if ((asset as any).infra_details) {
    try {
      const parsed = JSON.parse((asset as any).infra_details);
      if (parsed.infra && Array.isArray(parsed.infra) && parsed.infra.length > 0) {
        infraItems = parsed.infra.map((item: any) => ({
          icon: item.icon || '📌',
          label: item.label || '',
          status: item.status || '',
        }));
      }
      if (parsed.env && Array.isArray(parsed.env) && parsed.env.length > 0) {
        envItems = parsed.env.map((item: any) => ({
          icon: item.icon || '📌',
          label: item.label || '',
          value: item.value || '',
        }));
      }
    } catch {}
  }

  const siteUrl = 'https://z.zjd.cn';
  // 取第一张图片的原始 URL（兼容 {url,thumb} 和纯字符串格式）
  const firstImageRaw = imageUrls.length > 0
    ? (typeof imageUrls[0] === 'object' ? (imageUrls[0] as any).url || (imageUrls[0] as any).thumb || '' : imageUrls[0])
    : '';
  // 绝对 URL 直接用，已含 /api/images/ 的直接拼域名，其他走代理
  // JSSDK 分享图片：优先用资产图片，外链也尝试用
  let shareImage = `${siteUrl}/logo-share.jpg`;
  if (firstImageRaw) {
    if (firstImageRaw.startsWith('/api/images/')) {
      shareImage = `${siteUrl}${firstImageRaw}`;
    } else if (firstImageRaw.startsWith('http')) {
      shareImage = firstImageRaw;
    }
  }

  const areaText = formatAssetArea(asset.area_mu, (asset as any).area_unit);
  const priceText = formatAssetPrice(asset.price_year, (asset as any).price_unit, asset.price_total);
  const leaseText = asset.lease_years ? `${asset.lease_years}年` : '';
  const summaryText = shareSummary(asset);

  // JSON-LD 结构化数据
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'RealEstate',
    name: asset.title,
    description: asset.description?.replace(/<[^>]*>/g, '').substring(0, 200),
    url: `${siteUrl}/asset/${asset.id}`,
    image: shareImage,
    address: {
      '@type': 'PostalAddress',
      addressLocality: asset.city || '',
      addressRegion: asset.province || '',
      streetAddress: asset.address || '',
    },
    ...(asset.area_mu ? { floorSize: { '@type': 'QuantitativeValue', value: asset.area_mu, unitText: (asset as any).area_unit || '亩' } } : {}),
    ...(asset.price_year ? { price: { '@type': 'MonetaryAmount', value: asset.price_year, currency: 'CNY', description: (asset as any).price_unit || '万元/年' } } : {}),
    offers: {
      '@type': 'Offer',
      price: asset.price_year || 0,
      priceCurrency: 'CNY',
      availability: 'https://schema.org/InStock',
    },
  };

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '首页', item: siteUrl },
      { '@type': 'ListItem', position: 2, name: '搜索', item: `${siteUrl}/search` },
      { '@type': 'ListItem', position: 3, name: asset.title, item: `${siteUrl}/asset/${asset.id}` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
<main className="pt-20 pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Breadcrumb */}
          <div className="text-sm text-gray-400 mb-6">
            <a href="/" className="hover:text-brand-green">首页</a>
            <span className="mx-2">/</span>
            <a href="/search" className="hover:text-brand-green">搜索</a>
            <span className="mx-2">/</span>
            <span className="text-gray-700">{asset.title}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" style={{ alignItems: 'start' }}>
            {/* Main content */}
            <div className="lg:col-span-2 space-y-6">
              
              {/* ✅ 修改点：使用新的 MediaGallery 组件替换原来的单图展示 */}
              <MediaGallery images={imageUrls} video={asset.video_url} />

              {/* Title */}
              <div>
                <div className="flex items-center space-x-2 mb-2 flex-wrap">
                  <span className="text-xs bg-brand-green text-white px-2 py-0.5 rounded">
                                        {((asset as any).publisher_role === 'project_publisher') ? '交易所' : (asset.source_type === 'official' ? '官方原矿' : asset.source_type === 'village' ? '村委直营' : '个人发布')}
                  </span>
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">{asset.asset_type || '资产'}</span>
                  {asset.certification === 'certified' && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded">✅ 已确权</span>}
                  <span className="text-xs text-gray-400">{(asset as any).asset_code || `ZJD-${String(asset.id).padStart(5, '0')}`}</span>
                </div>
                <h1 className="text-2xl font-bold text-gray-900">{asset.title}</h1>
                <p className="text-gray-500 mt-1">{asset.location || [asset.province, asset.city, asset.district].filter(Boolean).join(' · ')}</p>
                {asset.user_id && (
                  <a href={`/publisher/${asset.user_id}`} className="inline-flex items-center gap-2 mt-2 text-sm text-gray-500 hover:text-brand-green transition-colors">
                    {(asset as any).publisher_avatar ? (
                      <img src={(asset as any).publisher_avatar} alt="" className="w-6 h-6 rounded-full object-cover" />
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-400">{(asset as any).publisher_name?.charAt(0) || '?'}</span>
                    )}
                    <span>{(asset as any).publisher_name || '平台'}</span>
                    <span className="text-xs text-gray-300">· 查看资料 →</span>
                  </a>
                )}
              </div>

              {/* Key metrics：类型 / 价格 / 面积 / 流转期限 */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: '资产类型', value: asset.asset_type || '-', color: 'text-gray-900' },
                  { label: '价格', value: priceText, color: 'text-brand-green' },
                  { label: '面积', value: areaText || '-', color: 'text-gray-900' },
                  { label: '流转期限', value: leaseText || '面议', color: 'text-gray-900' },
                ].map((m) => (
                  <div key={m.label} className="bg-gray-50 rounded-xl p-4 text-center">
                    <div className="text-xs text-gray-400 mb-1">{m.label}</div>
                    <div className={`text-lg font-bold ${m.color}`}>{m.value}</div>
                  </div>
                ))}
              </div>

              {/* 权证信息 */}
              {(() => {
                let certData: any = null;
                try { if (asset.cert_info) certData = JSON.parse(asset.cert_info); } catch {}
                if (!certData && asset.certification === 'uncertified') return null;
                return (
                  <div className="bg-white rounded-xl border border-gray-100 p-6">
                    <h2 className="font-bold text-gray-900 mb-4">📋 权证信息</h2>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="text-center p-3 bg-gray-50 rounded-lg">
                        <div className="text-xs text-gray-400 mb-1">权属类型</div>
                        <div className="text-sm font-bold text-gray-900">{certData?.ownership_type || '待确认'}</div>
                      </div>
                      <div className="text-center p-3 bg-gray-50 rounded-lg">
                        <div className="text-xs text-gray-400 mb-1">权证类型</div>
                        <div className="text-sm font-bold text-gray-900">{certData?.cert_type || '待确认'}</div>
                      </div>
                      <div className="text-center p-3 bg-gray-50 rounded-lg">
                        <div className="text-xs text-gray-400 mb-1">确权状态</div>
                        <div className={`text-sm font-bold ${asset.certification === 'certified' ? 'text-green-600' : asset.certification === 'pending' ? 'text-yellow-600' : 'text-gray-500'}`}>
                          {asset.certification === 'certified' ? '已确权' : asset.certification === 'pending' ? '待确权' : '未确权'}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Description */}
              {asset.description && (
                <div className="bg-white rounded-xl border border-gray-100 p-6">
                  <h2 className="font-bold text-gray-900 mb-3">资产描述</h2>
                  <div className="text-gray-600 text-sm leading-relaxed prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: asset.description }} />
                </div>
              )}

              {/* Infrastructure details */}
              <div className="bg-white rounded-xl border border-gray-100 p-6">
                <h2 className="font-bold text-gray-900 mb-4">基础设施配套明细</h2>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {infraItems.map((item) => (
                    <div key={item.label} className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
                      <span className="text-xl">{item.icon}</span>
                      <div>
                        <div className="text-xs text-gray-400">{item.label}</div>
                        <div className="text-sm font-medium text-gray-900">{item.status}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Environment */}
              <div className="bg-white rounded-xl border border-gray-100 p-6">
                <h2 className="font-bold text-gray-900 mb-4">环境与产业集群</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {envItems.map((e) => (
                    <div key={e.label} className="text-center p-3 bg-gray-50 rounded-lg">
                      <div className="text-2xl mb-1">{e.icon}</div>
                      <div className="text-xs text-gray-400">{e.label}</div>
                      <div className="text-sm font-bold text-gray-900">{e.value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 交通信息 */}
              {(() => {
                let transport: any = null;
                try { if (asset.transport_info) transport = JSON.parse(asset.transport_info); } catch {}
                if (!transport) return null;
                const items = [
                  transport.highway && { icon: '🚗', label: '距高速出口', value: transport.highway },
                  transport.rail && { icon: '🚄', label: '距高铁站', value: transport.rail },
                  transport.airport && { icon: '✈️', label: '距机场', value: transport.airport },
                  transport.bus && { icon: '🚌', label: '公交', value: transport.bus },
                  transport.metro && { icon: '🚇', label: '地铁', value: transport.metro },
                ].filter(Boolean);
                if (items.length === 0) return null;
                return (
                  <div className="bg-white rounded-xl border border-gray-100 p-6">
                    <h2 className="font-bold text-gray-900 mb-4">🚗 交通信息</h2>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      {items.map((item: any) => (
                        <div key={item.label} className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
                          <span className="text-xl">{item.icon}</span>
                          <div>
                            <div className="text-xs text-gray-400">{item.label}</div>
                            <div className="text-sm font-medium text-gray-900">{item.value}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}


            </div>

            {/* Sidebar */}
            <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
              {/* 预约带看 */}
              {/* 收藏按钮 */}
              <FavoriteButton assetId={asset.id} />

              {/* 预约带看 */}
              <BookingButton assetId={asset.id} assetTitle={asset.title} />

              {/* 参投认购 */}
              <InvestCard
                assetId={asset.id}
                assetType="asset"
                assetTitle={asset.title}
                investEnabled={!!asset.invest_enabled}
                totalShares={asset.invest_total_shares || 0}
                sharePrice={asset.invest_share_price || 0}
                minShares={asset.invest_min_shares || 1}
                soldShares={asset.invest_sold_shares || 0}
              />

              {/* 一键分享：标题 + 面积 + 年限 + 价格 + 图片 */}
              <ShareButton
                title={asset.title}
                text={summaryText}
                url={`https://z.zjd.cn/asset/${asset.id}`}
              />

              {/* 交易保障服务 */}
              {(professionals.notary.length > 0 || professionals.lawyer.length > 0 || professionals.fengshui.length > 0) && (
                <div className="bg-white rounded-xl border border-gray-100 p-5">
                  <h3 className="font-bold text-gray-900 mb-3">🛡️ 交易保障服务</h3>
                  <div className="space-y-3">
                    {([
                      { type: 'notary', icon: '📋', label: '公证服务', list: professionals.notary },
                      { type: 'lawyer', icon: '⚖️', label: '法律服务', list: professionals.lawyer },
                      { type: 'fengshui', icon: '🏔️', label: '风水勘察', list: professionals.fengshui },
                    ] as const).map(group => (
                      group.list.length > 0 && (
                        <Link
                          key={group.type}
                          href={`/services/${group.list[0].id}`}
                          className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                        >
                          <span className="text-xl">{group.icon}</span>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-gray-900">{group.label}</div>
                            <div className="text-xs text-gray-500 truncate">
                              {group.list[0].org_name || group.list[0].name} ⭐{group.list[0].rating.toFixed(1)}
                            </div>
                          </div>
                          <span className="text-xs text-brand-green">预约 →</span>
                        </Link>
                      )
                    ))}
                    <Link href="/services" className="block text-center text-xs text-brand-green hover:underline pt-1">
                      查看全部服务商 →
                    </Link>
                  </div>
                </div>
              )}

              {/* 发布者信息 */}
              {asset.user_id && (
                <a href={`/publisher/${asset.user_id}`} className="block bg-white rounded-xl border border-gray-100 p-5 card-hover">
                  <div className="flex items-center space-x-3">
                    {(asset as any).publisher_avatar ? (
                      <img src={(asset as any).publisher_avatar} alt="" className="w-12 h-12 rounded-full object-cover" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-lg font-bold text-gray-400">
                        {(asset as any).publisher_name?.charAt(0) || '?'}
                      </div>
                    )}
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-gray-900">{(asset as any).publisher_name || '平台'}</span>
                        {((asset as any).publisher_role === 'project_publisher') && (
                          <span className="text-xs bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded">交易所</span>
                        )}
                        {((asset as any).publisher_role === 'village_org') && (
                          <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded">村集体</span>
                        )}
                        {((asset as any).publisher_role === 'broker') && (
                          <span className="text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">合伙人</span>
                        )}
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5">查看发布者资料 →</div>
                    </div>
                  </div>
                </a>
              )}

              {/* Contact + Attachments */}
              <ContactCard
               assetId={asset.id}
                assetType="asset"
                phone={asset.contact_phone}
                name={asset.contact_name}
              />

              {/* Similar assets */}
              {similarFiltered.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-100 p-6">
                  <h3 className="font-bold text-gray-900 mb-3">相似推荐</h3>
                  <div className="space-y-3">
                    {similarFiltered.map((s) => (
                      <a key={s.id} href={`/asset/${s.id}`} className="flex items-center space-x-3 p-2 rounded-lg hover:bg-gray-50 cursor-pointer">
                        <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center text-lg">🏘️</div>
                        <div>
                          <div className="text-sm font-medium text-gray-700">{s.title}</div>
                          <div className="text-xs text-gray-400">
                            {[
                              formatAssetArea((s as any).area_mu, (s as any).area_unit),
                              formatAssetPrice((s as any).price_year, (s as any).price_unit, (s as any).price_total),
                            ].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
      
    </>
  );
}
