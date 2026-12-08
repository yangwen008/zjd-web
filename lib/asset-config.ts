// 资产统一配置：类型 / 单位 / 基建配套 / 展示格式化
// Web 端与小程序端（mini-program/app.js）、数据库 asset_types 三方对齐。
// 修改类型/单位时，三处需同步：本文件、mini-program/app.js、sql 迁移。

/* ─── 资产类型（统一新清单） ─── */
export interface AssetTypeDef {
  value: string;
  icon: string;
  category: 'land' | 'building'; // 地类→亩，房类→m²
}

export const ASSET_TYPES: AssetTypeDef[] = [
  { value: '耕地', icon: '🌾', category: 'land' },
  { value: '林地', icon: '🌲', category: 'land' },
  { value: '果园', icon: '🍊', category: 'land' },
  { value: '荒山', icon: '⛰️', category: 'land' },
  { value: '养殖用地', icon: '🐟', category: 'land' },
  { value: '水域', icon: '🌊', category: 'land' },
  { value: '林盘', icon: '🌿', category: 'land' },
  { value: '农房', icon: '🏘️', category: 'building' },
  { value: '厂房', icon: '🏭', category: 'building' },
  { value: '商铺', icon: '🏪', category: 'building' },
  { value: '商业', icon: '🏬', category: 'building' },
  { value: '集体建设用地', icon: '🏗️', category: 'building' },
  { value: '国有建设用地', icon: '🏛️', category: 'building' },
  { value: '古村落', icon: '🏚️', category: 'building' },
  { value: '民宿群', icon: '🏡', category: 'building' },
];

export const ASSET_TYPE_VALUES = ASSET_TYPES.map((t) => t.value);

const LAND_TYPES = new Set(ASSET_TYPES.filter((t) => t.category === 'land').map((t) => t.value));

export function isLandType(type?: string | null): boolean {
  return !!type && LAND_TYPES.has(type);
}

export function getAssetTypeIcon(type?: string | null): string {
  return ASSET_TYPES.find((t) => t.value === type)?.icon || '🏞️';
}

/* ─── 单位 ─── */
export const AREA_UNITS = ['亩', 'm²'] as const;
export type AreaUnit = (typeof AREA_UNITS)[number];

export const PRICE_UNITS = ['万元/年', '元/亩/年', '元/m²/年', '元/年'] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];

// 按资产类别给默认单位：地类→亩/元·亩⁻¹·年⁻¹；房类→m²/元·m⁻²·年⁻¹
export function getDefaultUnits(assetType?: string | null): { area_unit: string; price_unit: string } {
  return isLandType(assetType)
    ? { area_unit: '亩', price_unit: '元/亩/年' }
    : { area_unit: 'm²', price_unit: '元/m²/年' };
}

/* ─── 展示格式化 ─── */
export function formatAssetArea(
  area: number | string | null | undefined,
  unit?: string | null
): string {
  if (area === null || area === undefined || area === '') return '';
  return `${area} ${unit || '亩'}`;
}

export function formatAssetPrice(
  priceYear: number | string | null | undefined,
  unit?: string | null,
  priceTotal?: number | string | null | undefined
): string {
  if (priceYear !== null && priceYear !== undefined && priceYear !== '') {
    return `${priceYear} ${unit || '万元/年'}`;
  }
  if (priceTotal !== null && priceTotal !== undefined && priceTotal !== '') {
    return `${priceTotal} 万`;
  }
  return '价格面议';
}

/* ─── 基建配套（每项三态） ─── */
export const INFRA_STATUSES = ['已通', '未通', '无法开通'] as const;
export type InfraStatus = (typeof INFRA_STATUSES)[number];

export interface InfraItemDef {
  key: string;
  icon: string;
  label: string;
}

export const INFRA_ITEMS: InfraItemDef[] = [
  { key: 'water_tap', icon: '🚰', label: '自来水' },
  { key: 'water_well', icon: '💧', label: '井水' },
  { key: 'water_spring', icon: '⛲', label: '山泉水' },
  { key: 'power_residential', icon: '💡', label: '民用电' },
  { key: 'power_three_phase', icon: '⚡', label: '三相电' },
  { key: 'gas', icon: '🔥', label: '天然气' },
  { key: 'network', icon: '📶', label: '网络' },
  { key: 'road', icon: '🛣️', label: '道路' },
  { key: 'sewage', icon: '🚽', label: '排污' },
];

// 旧数据 key → 新 key 的兼容映射（编辑回显时用）
export const LEGACY_INFRA_KEY_MAP: Record<string, string> = {
  electricity: 'power_residential',
  water: 'water_tap',
};
