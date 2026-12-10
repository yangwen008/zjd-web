// lib/seo.ts — 全站 SEO 统一工具：metadata builder + JSON-LD schema 构建器
import type { Metadata } from 'next';

export const SITE_URL = 'https://z.zjd.cn';
export const SITE_NAME = 'z.zjd.cn 农村闲置资源';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/logo-share.jpg`;

/**
 * 统一构建页面 metadata（title 模板 / canonical / OG / Twitter / itemprop）
 * 各详情页只需传入最小参数，避免散落重复逻辑。
 */
export function buildPageMetadata(opts: {
  title: string;          // 页面纯标题（不含站点后缀）
  description: string;
  path: string;           // 如 '/asset/123'，用于 canonical 和 og:url
  keywords?: string;
  image?: string;         // 绝对 URL，默认 DEFAULT_OG_IMAGE
  imageWidth?: number;
  imageHeight?: number;
  ogType?: 'website' | 'article' | 'profile';
}): Metadata {
  const image = opts.image || DEFAULT_OG_IMAGE;
  // 站点后缀统一由根布局的 title.template 追加，这里只输出页面纯标题
  const fullTitle = opts.title;
  return {
    title: fullTitle,
    description: opts.description,
    keywords: opts.keywords,
    alternates: { canonical: opts.path },
    openGraph: {
      title: opts.title,
      description: opts.description,
      url: `${SITE_URL}${opts.path}`,
      siteName: SITE_NAME,
      locale: 'zh_CN',
      type: opts.ogType || 'website',
      images: [{ url: image, width: opts.imageWidth || 800, height: opts.imageHeight || 600 }],
    },
    twitter: {
      card: 'summary_large_image',
      title: opts.title,
      description: opts.description,
      images: [image],
    },
    other: {
      'itemprop:name': opts.title,
      'itemprop:description': opts.description,
      'itemprop:image': image,
    },
  };
}

/* ──────────────── JSON-LD schema 构建器 ──────────────── */

export function orgSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'z.zjd.cn 农村闲置资源',
    url: SITE_URL,
    logo: `${SITE_URL}/logo.png`,
    description: '乡村资产数字化绿色流转中枢，提供宅基地、农房、林地、耕地等闲置资源的发布、撮合与流转服务。',
    sameAs: [SITE_URL],
  };
}

export function websiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export interface Crumb {
  name: string;
  path: string; // 如 '/asset/123' 或 '#'（最后一级当前页）
}

export function breadcrumbSchema(crumbs: Crumb[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: c.path.startsWith('http') ? c.path : (c.path === '#' ? undefined : `${SITE_URL}${c.path}`),
    })),
  };
}

/** 资产详情 Product/RealEstateListing schema */
export function assetSchema(asset: {
  id: number | string;
  title: string;
  description: string;
  priceYear?: number | null;
  areaMu?: number | null;
  province?: string | null;
  city?: string | null;
  location?: string | null;
  assetType?: string | null;
  images?: string[];
}) {
  const image = asset.images && asset.images.length > 0 ? asset.images[0] : DEFAULT_OG_IMAGE;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: asset.title,
    description: asset.description,
    image: [image],
    url: `${SITE_URL}/asset/${asset.id}`,
    category: asset.assetType || '乡村闲置资产',
    offers: {
      '@type': 'Offer',
      priceCurrency: 'CNY',
      price: asset.priceYear ? asset.priceYear * 10000 : undefined,
      priceValidUntil: '2027-12-31',
      availability: 'https://schema.org/InStock',
      url: `${SITE_URL}/asset/${asset.id}`,
    },
  };
}
