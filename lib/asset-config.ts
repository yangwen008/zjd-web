// 资产统一配置：类型 / 单位 / 基建配套 / 展示格式化
// Web 端与小程序端（mini-program/app.js）、数据库 asset_types 三方对齐。
// 修改类型/单位时，三处需同步：本文件、mini-program/app.js、sql 迁移。

/* ─── 资产类型（统一新清单） ─── */
// priceMode 决定发布时“价格”怎么填：
//   annual  → 填年租金总价（万元/年），如农房/古村落/民宿群
//   perMu   → 填每亩每年单价（元/亩/年），自动算年租金，如耕地/林地/果园…及建设用地
//   perSqm  → 填每平米每年单价（元/m²/年），自动算年租金，如厂房/商铺/商业
// areaUnit 与 priceMode 绑定：perMu→亩，annual/perSqm→m²，保证“单价×面积”口径一致。
export type PriceMode = 'annual' | 'perMu' | 'perSqm';

export interface AssetTypeDef {
  value: string;
  icon: string;
  category: 'land' | 'building';
  areaUnit: '亩' | 'm²';
  priceMode: PriceMode;
}

export const ASSET_TYPES: AssetTypeDef[] = [
  { value: '耕地', icon: '🌾', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '林地', icon: '🌲', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '果园', icon: '🍊', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '荒山', icon: '⛰️', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '养殖用地', icon: '🐟', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '水域', icon: '🌊', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '林盘', icon: '🌿', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '集体建设用地', icon: '🏗️', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '国有建设用地', icon: '🏛️', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '农房', icon: '🏘️', category: 'building', areaUnit: 'm²', priceMode: 'annual' },
  { value: '古村落', icon: '🏚️', category: 'building', areaUnit: 'm²', priceMode: 'annual' },
  { value: '民宿群', icon: '🏡', category: 'building', areaUnit: 'm²', priceMode: 'annual' },
  { value: '厂房', icon: '🏭', category: 'building', areaUnit: 'm²', priceMode: 'perSqm' },
  { value: '商铺', icon: '🏪', category: 'building', areaUnit: 'm²', priceMode: 'perSqm' },
  { value: '商业', icon: '🏬', category: 'building', areaUnit: 'm²', priceMode: 'perSqm' },
  // 以下为数据库存量实际存在、但字典曾遗漏的类型（与 asset_types 表、mini-program/app.js 三处对齐）
  { value: '茶园', icon: '🍵', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '宅基地', icon: '🏠', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
  { value: '古宅群', icon: '🏚️', category: 'building', areaUnit: 'm²', priceMode: 'annual' },
  { value: '其他', icon: '🏞️', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
];

export const ASSET_TYPE_VALUES = ASSET_TYPES.map((t) => t.value);

const LAND_TYPES = new Set(ASSET_TYPES.filter((t) => t.category === 'land').map((t) => t.value));

export function isLandType(type?: string | null): boolean {
  return !!type && LAND_TYPES.has(type);
}

export function getAssetTypeDef(type?: string | null): AssetTypeDef | undefined {
  return ASSET_TYPES.find((t) => t.value === type);
}

export function getAssetTypeIcon(type?: string | null): string {
  return getAssetTypeDef(type)?.icon || '🏞️';
}

/* ─── 按资产类型决定价格信息怎么填 ─── */
export interface PriceConfig {
  priceUnit: string;
  areaUnit: string;
  priceMode: PriceMode;
  label: string; // 输入框标签：年租金 / 单价
  placeholder: string;
  step: string;
  showAnnualPreview: boolean;
  previewHint?: string;
}

export function getPriceConfig(assetType?: string | null): PriceConfig {
  const def = getAssetTypeDef(assetType);
  switch (def?.priceMode) {
    case 'perMu':
      return {
        priceUnit: '元/亩/年', areaUnit: '亩', priceMode: 'perMu',
        label: '单价', placeholder: '每亩每年（元）', step: '0.01',
        showAnnualPreview: true, previewHint: '年租金 = 单价 × 面积',
      };
    case 'perSqm':
      return {
        priceUnit: '元/m²/年', areaUnit: 'm²', priceMode: 'perSqm',
        label: '单价', placeholder: '每平米每年（元）', step: '0.01',
        showAnnualPreview: true, previewHint: '年租金 = 单价 × 面积',
      };
    case 'annual':
    default:
      return {
        priceUnit: '万元/年', areaUnit: 'm²', priceMode: 'annual',
        label: '年租金', placeholder: '每年（万元）', step: '0.1',
        showAnnualPreview: false,
      };
  }
}

// 由单价 + 面积反推年租金（万元/年），用于表单预览与参投单价自动计算
export function computeAnnualRent(
  priceYear: number | string | null | undefined,
  priceUnit?: string | null,
  area?: number | string | null | undefined
): { wan: number; text: string } | null {
  const py = parseFloat(String(priceYear ?? ''));
  if (!isFinite(py) || py <= 0) return null;
  let wan: number;
  if (priceUnit === '元/亩/年' || priceUnit === '元/m²/年') {
    const ar = parseFloat(String(area ?? ''));
    if (!isFinite(ar) || ar <= 0) return null;
    wan = (py * ar) / 10000;
  } else if (priceUnit === '元/年') {
    wan = py / 10000;
  } else {
    // 万元/年（或空）直接即年租金
    wan = py;
  }
  const digits = wan >= 100 ? 0 : wan >= 1 ? 1 : 2;
  return { wan, text: `${wan.toFixed(digits)} 万元/年` };
}

/* ─── 单位 ─── */
export const AREA_UNITS = ['亩', 'm²'] as const;
export type AreaUnit = (typeof AREA_UNITS)[number];

export const PRICE_UNITS = ['万元/年', '元/亩/年', '元/m²/年', '元/年'] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];

// 兼容旧调用：按资产类型给默认单位（委托给 getPriceConfig）
export function getDefaultUnits(assetType?: string | null): { area_unit: string; price_unit: string } {
  const c = getPriceConfig(assetType);
  return { area_unit: c.areaUnit, price_unit: c.priceUnit };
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
