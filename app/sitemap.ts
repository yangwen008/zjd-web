import type { MetadataRoute } from 'next';
import { query } from '@/lib/db';
import { getMarketData, getInfraRatings, getProfessionals } from '@/lib/data';
import { ASSET_TYPES } from '@/lib/asset-config';

export const runtime = 'edge';
export const revalidate = 3600; // 1小时缓存

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://z.zjd.cn';
  // 固定站点级更新时间，避免每次重新生成都变化导致爬虫频繁重抓
  const siteUpdated = new Date('2025-06-01');

  // 静态页面（注意：/login /register /pending-review 等已在 robots.txt disallow，不纳入 sitemap）
  const staticPages: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: siteUpdated, changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/search`, lastModified: siteUpdated, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/regions`, lastModified: siteUpdated, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/market-index`, lastModified: siteUpdated, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/brokers`, lastModified: siteUpdated, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/bulk-projects`, lastModified: siteUpdated, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/infra-rating`, lastModified: siteUpdated, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/village`, lastModified: siteUpdated, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/smart-search`, lastModified: siteUpdated, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${baseUrl}/services`, lastModified: siteUpdated, changeFrequency: 'weekly', priority: 0.7 },
  ];

  // 资产分类聚合页
  const categoryPages: MetadataRoute.Sitemap = ASSET_TYPES.map((t) => ({
    url: `${baseUrl}/category/${encodeURIComponent(t.value)}`,
    lastModified: siteUpdated,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }));

  // 城市聚合页（仅收录有资产的活跃城市）
  let regionPages: MetadataRoute.Sitemap = [];
  try {
    const cities = await query<{ province: string; city: string }>(
      "SELECT province, city FROM assets WHERE status = 'approved' AND province IS NOT NULL AND city IS NOT NULL GROUP BY province, city HAVING COUNT(*) >= 3 ORDER BY COUNT(*) DESC LIMIT 300"
    );
    regionPages = cities.map((c) => ({
      url: `${baseUrl}/regions/${encodeURIComponent(c.province)}/${encodeURIComponent(c.city)}`,
      lastModified: siteUpdated,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    }));
  } catch {}

  // 动态资产页面
  let assetPages: MetadataRoute.Sitemap = [];
  try {
    const assets = await query<{ id: number; updated_at: string }>(
      "SELECT id, updated_at FROM assets WHERE status = 'approved' ORDER BY updated_at DESC LIMIT 5000"
    );
    assetPages = assets.map((a) => ({
      url: `${baseUrl}/asset/${a.id}`,
      lastModified: new Date(a.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }));
  } catch {}

  // 动态大宗项目页面
  let bulkPages: MetadataRoute.Sitemap = [];
  try {
    const bulks = await query<{ id: number; updated_at: string }>(
      "SELECT id, updated_at FROM bulk_projects WHERE status = 'approved' ORDER BY updated_at DESC LIMIT 1000"
    );
    bulkPages = bulks.map((b) => ({
      url: `${baseUrl}/bulk-projects/${b.id}`,
      lastModified: new Date(b.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));
  } catch {}

  // 合伙人页面
  let brokerPages: MetadataRoute.Sitemap = [];
  try {
    const brokers = await query<{ id: number; created_at: string }>(
      "SELECT id, created_at FROM brokers WHERE status = 'active' ORDER BY created_at DESC LIMIT 500"
    );
    brokerPages = brokers.map((b) => ({
      url: `${baseUrl}/brokers/${b.id}`,
      lastModified: new Date(b.created_at),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));
  } catch {}

  // 省级行情页
  let marketPages: MetadataRoute.Sitemap = [];
  try {
    const markets = await getMarketData();
    marketPages = markets.map((m) => ({
      url: `${baseUrl}/market-index/${encodeURIComponent(m.province)}`,
      lastModified: m.updated_at ? new Date(m.updated_at) : siteUpdated,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));
  } catch {}

  // 基建评级详情
  let infraPages: MetadataRoute.Sitemap = [];
  try {
    const infra = await getInfraRatings();
    infraPages = infra.map((r) => ({
      url: `${baseUrl}/infra-rating/${r.id}`,
      lastModified: r.updated_at ? new Date(r.updated_at) : siteUpdated,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));
  } catch {}

  // 服务详情页
  let servicePages: MetadataRoute.Sitemap = [];
  try {
    const pros = await getProfessionals({});
    servicePages = pros.map((p) => ({
      url: `${baseUrl}/services/${p.id}`,
      lastModified: siteUpdated,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));
  } catch {}

  // 发布者主页（仅纳入有已审核资产的用户）
  let publisherPages: MetadataRoute.Sitemap = [];
  try {
    const pubs = await query<{ id: number }>(
      "SELECT u.id FROM users u WHERE u.status = 'active' AND EXISTS (SELECT 1 FROM assets a WHERE a.user_id = u.id AND a.status = 'approved') ORDER BY u.id DESC LIMIT 2000"
    );
    publisherPages = pubs.map((p) => ({
      url: `${baseUrl}/publisher/${p.id}`,
      lastModified: siteUpdated,
      changeFrequency: 'weekly' as const,
      priority: 0.5,
    }));
  } catch {}

  return [
    ...staticPages,
    ...categoryPages,
    ...regionPages,
    ...assetPages,
    ...bulkPages,
    ...brokerPages,
    ...marketPages,
    ...infraPages,
    ...servicePages,
    ...publisherPages,
  ];
}
