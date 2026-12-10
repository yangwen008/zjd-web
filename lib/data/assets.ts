// lib/data/assets.ts — 资产查询

import { query, queryOne } from '../db';
import { maskRow } from '../phone-crypto';
import { ASSET_TYPE_VALUES } from '../asset-config';

export interface Asset {
  id: number;
  publisher_name?: string;
  publisher_role?: string;
  publisher_avatar?: string;
  asset_code?: string;
  title: string;
  description: string | null;
  location: string | null;
  province: string | null;
  city: string | null;
  district: string | null;
  address: string | null;
  area_mu: number | null;
  area_unit?: string | null;
  price_year: number | null;
  price_unit?: string | null;
  price_total: number | null;
  lease_years: number | null;
  asset_type: string | null;
  source_type: string;
  source_url: string | null;
  source_site: string | null;
  images: string | null;
  video_url: string | null;
  gps_lat: number | null;
  gps_lng: number | null;
  contact_phone: string | null;
  contact_name: string | null;
  views: number;
  status: string;
  featured: number;
  user_id: number | null;
  raw_html: string | null;
  ai_extracted: string | null;
  infra_details: string | null;
  transport_info: string | null;
  cert_info: string | null;
  certification: string;
  transfer_type: string | null;
  invest_enabled: number;
  invest_total_shares: number | null;
  invest_share_price: number | null;
  invest_min_shares: number;
  invest_sold_shares: number;
  created_at: string;
  updated_at: string;
}

function enrichPublisherName(assets: Asset[]): Asset[] {
  return assets.map(a => ({
    ...a,
    publisher_name: (a as any).publisher_name || '平台',
    publisher_role: (a as any).publisher_role || 'user',
    publisher_avatar: (a as any).publisher_avatar || null,
  }));
}

// 公开读取统一电话脱敏（完整号码只能通过 /api/unlock 登录解锁获取）
async function maskAssets(rows: Asset[]): Promise<Asset[]> {
  return Promise.all(rows.map((a) => maskRow(a)));
}

export interface AssetFilters {
  source?: string;
  province?: string;
  city?: string;
  prior_province?: string;
  asset_type?: string;
  areaMin?: number;
  areaMax?: number;
  priceMin?: number;
  priceMax?: number;
  search?: string;
  sort?: string;
  page?: number;
  limit?: number;
  featured?: boolean;
}

/* ─── 搜索：分词 + 类型同义词扩展 ───
 * 解决“都江堰林地”搜不到“都江堰…林盘”这类问题：
 * 1) 用类型词典把输入切成多个 token，token 之间 AND（可命中不同字段）；
 * 2) 类型词做同义词扩展（林地≈林盘、农房≈古宅/宅基地 等）；
 * 3) 整串 LIKE 作为保底，与分词结果取并集，不丢失原有命中。
 */
// 注意：键同时进入 SEARCH_TYPE_DICT（分词词典），因此数据库里所有存量类型
// 都必须在这里有键，否则“都江堰茶园”这类组合会因“茶园”不在词典而整串粘连、搜不到。
const TYPE_SYNONYMS: Record<string, string[]> = {
  // 林地类
  林地: ['林盘'], 林盘: ['林地'],
  // 房屋类（农房/古宅/宅基地/古宅群 互搜）
  农房: ['古宅', '宅基地', '古宅群'], 古宅: ['农房', '宅基地', '古宅群'],
  宅基地: ['农房', '古宅', '古宅群'], 古宅群: ['农房', '古宅', '宅基地'],
  // 种植类
  耕地: ['种植'], 种植: ['耕地'],
  // 商业类（商铺 是存量类型，配置清单叫“商业”）
  商业: ['经营性', '商铺'], 经营性: ['商业', '商铺'], 商铺: ['商业', '经营性'],
  // 茶园/果园/茶山 互搜：用户口语“茶山”应命中“茶园”资产
  茶园: ['茶山', '果园'], 茶山: ['茶园', '果园'], 果园: ['茶园', '茶山'],
  // 存量类型纳入分词词典（保证能被切开；不强行扩到其他类型）
  厂房: [], 古村落: [], 民宿群: [], 其他: [],
  // 常见口语别名
  房子: ['农房', '宅基地', '古宅群'], 房屋: ['农房', '宅基地', '古宅群'],
};
const SEARCH_TYPE_DICT = new Set<string>([...ASSET_TYPE_VALUES, ...Object.keys(TYPE_SYNONYMS)]);

export function expandTypeToken(token: string): string[] {
  if (!SEARCH_TYPE_DICT.has(token)) return [];
  const set = new Set<string>([token]);
  (TYPE_SYNONYMS[token] || []).forEach((s) => set.add(s));
  return [...set];
}

export function tokenizeSearch(q: string): string[] {
  const cleaned = (q || '').trim();
  if (!cleaned) return [];
  const segments = cleaned.split(/[\s,，、。.·/\\|]+/).filter(Boolean);
  const tokens: string[] = [];
  for (const seg of segments) {
    let i = 0;
    let buf = '';
    while (i < seg.length) {
      // 正向最大匹配：优先匹配最长的类型词典词
      let matched = '';
      for (let len = Math.min(6, seg.length - i); len >= 1; len--) {
        if (SEARCH_TYPE_DICT.has(seg.slice(i, i + len))) { matched = seg.slice(i, i + len); break; }
      }
      if (matched) {
        if (buf) { tokens.push(buf); buf = ''; }
        tokens.push(matched);
        i += matched.length;
      } else {
        buf += seg[i];
        i++;
      }
    }
    if (buf) tokens.push(buf);
  }
  return [...new Set(tokens.filter((t) => t.length >= 1))];
}

/** 生成 2 字连读词组（bigram）用于兜底召回。
 *  当分词 AND 未命中（或类型词典未覆盖该词）时，任意 2 字子串命中 search_text 即返回，
 *  避免“都江堰茶山”这类查询因整串粘连而搜不到内容。
 *  限制最多 10 个，控制 D1 的 LIKE 次数与 CPU 用量。 */
export function buildSearchBigrams(q: string): string[] {
  const cleaned = (q || '').trim().replace(/[\s,，、。.·/\\|;；:：!！?？~～()（）\[\]【】]+/g, '');
  if (cleaned.length < 2) return [];
  const set = new Set<string>();
  for (let i = 0; i < cleaned.length - 1; i++) {
    set.add(cleaned.slice(i, i + 2));
    if (set.size >= 10) break;
  }
  return [...set];
}

function buildAssetQuery(params: AssetFilters, countOnly = false) {
  const {
    source, province, city, prior_province, asset_type, areaMin, areaMax,
    priceMin, priceMax, search, sort,
    page = 1, limit = 20, featured,
  } = params;

  const limitNum = Math.min(limit, 50);
  // 支持逗号分隔的多个类型（如「农房,宅基地」），便于把存量类型并入同一栏目
  const typeList = asset_type ? asset_type.split(',').map((t) => t.trim()).filter(Boolean) : [];
  let sql: string;
  let args: unknown[] = [];

  if (search) {
    // 搜索模式：分词 AND + 整串保底 OR，解决“都江堰林地”匹配不到“都江堰…林盘”
    const tokens = tokenizeSearch(search);
    const fullPattern = `%${search}%`;
    const selectClause = countOnly
      ? 'SELECT COUNT(*) as count'
      : `SELECT assets.*, u.nickname as publisher_name, u.role as publisher_role`;
    const joinClause = countOnly ? '' : ' LEFT JOIN users u ON assets.user_id = u.id';

    // 搜索只对预计算的 search_text 一列做 LIKE（写入时由触发器拼接 13 个字段维护，
    // 见 sql/asset-search-text-migration.sql），避免查询时全表逐行拼接，列读取从 13 降到 1，
    // 显著降低 D1 CPU 与用量。search_text 不含 raw_html。
    args = ['approved'];
    // 1) 保底：整串 LIKE（保留原有行为，不丢结果）
    let where = `assets.status = ? AND (assets.search_text LIKE ?`;
    args.push(fullPattern);

    // 2) 增强：拆词后每个 token 独立匹配（可命中不同字段），token 之间 AND
    if (tokens.length > 0) {
      const andGroups: string[] = [];
      for (const tok of tokens) {
        const pat = `%${tok}%`;
        const conds: string[] = [`assets.search_text LIKE ?`];
        args.push(pat);
        const typeList = expandTypeToken(tok);
        if (typeList.length > 0) {
          conds.push(`assets.asset_type IN (${typeList.map(() => '?').join(',')})`);
          typeList.forEach((t) => args.push(t));
        }
        andGroups.push(`(${conds.join(' OR ')})`);
      }
      where += ` OR (${andGroups.join(' AND ')})`;
    }

    // 3) 兜底：2 字连读词组 OR 匹配——分词未切开时，任意 2 字子串命中即召回，
    //    确保“都江堰茶山”至少能返回含“都江堰 / 茶山 / 都江”等词组的内容。
    const bigrams = buildSearchBigrams(search);
    if (bigrams.length > 0) {
      where += ` OR (${bigrams.map(() => 'assets.search_text LIKE ?').join(' OR ')})`;
      bigrams.forEach((b) => args.push(`%${b}%`));
    }
    where += ')';

    sql = `${selectClause} FROM assets${joinClause} WHERE ${where}`;
    if (source) { sql += ' AND assets.source_type = ?'; args.push(source); }
    if (typeList.length === 1) { sql += ' AND assets.asset_type = ?'; args.push(typeList[0]); }
    else if (typeList.length > 1) { sql += ` AND assets.asset_type IN (${typeList.map(() => '?').join(',')})`; typeList.forEach((t) => args.push(t)); }
    if (province) { sql += ' AND assets.province = ?'; args.push(province); }
    if (city) { sql += ' AND assets.city = ?'; args.push(city); }
    if (areaMin) { sql += ' AND assets.area_mu >= ?'; args.push(areaMin); }
    if (areaMax) { sql += ' AND assets.area_mu <= ?'; args.push(areaMax); }
    if (priceMin) { sql += ' AND assets.price_year >= ?'; args.push(priceMin); }
    if (priceMax) { sql += ' AND assets.price_year <= ?'; args.push(priceMax); }
    if (featured) { sql += ' AND assets.featured = 1'; }
  } else {
    const selectClause = countOnly ? 'SELECT COUNT(*) as count' : `SELECT assets.*, u.nickname as publisher_name, u.role as publisher_role`;
    const joinClause = countOnly ? '' : ' LEFT JOIN users u ON assets.user_id = u.id';
    sql = `${selectClause} FROM assets${joinClause} WHERE assets.status = ?`;
    args = ['approved'];
    if (source) { sql += ' AND source_type = ?'; args.push(source); }
    if (typeList.length === 1) { sql += ' AND asset_type = ?'; args.push(typeList[0]); }
    else if (typeList.length > 1) { sql += ` AND asset_type IN (${typeList.map(() => '?').join(',')})`; typeList.forEach((t) => args.push(t)); }
    if (province) { sql += ' AND province = ?'; args.push(province); }
    if (city) { sql += ' AND city = ?'; args.push(city); }
    if (areaMin) { sql += ' AND area_mu >= ?'; args.push(areaMin); }
    if (areaMax) { sql += ' AND area_mu <= ?'; args.push(areaMax); }
    if (priceMin) { sql += ' AND price_year >= ?'; args.push(priceMin); }
    if (priceMax) { sql += ' AND price_year <= ?'; args.push(priceMax); }
    if (featured) { sql += ' AND featured = 1'; }
  }

  if (!countOnly) {
    const orderBy = sort === 'price' ? 'price_year ASC' : sort === 'newest' ? 'created_at DESC' : 'views DESC';
    // prior_province：定位范围内资源排前面，全国资源排后面（不做过滤）
    const priorOrder = prior_province ? '(assets.province = ?) DESC, ' : '';
    sql += ` ORDER BY ${priorOrder}featured DESC, ${orderBy} LIMIT ? OFFSET ?`;
    if (prior_province) args.push(prior_province);
    args.push(limitNum, (page - 1) * limitNum);
  }

  return { sql, args };
}

export async function getAssets(params: AssetFilters = {}): Promise<Asset[]> {
  const { sql, args } = buildAssetQuery(params);
  const assets = await query<Asset>(sql, ...args);
  return enrichPublisherName(await maskAssets(assets));
}

export async function getAssetsCount(params: AssetFilters = {}): Promise<number> {
  const { sql, args } = buildAssetQuery(params, true);
  const row = await queryOne<{ count: number }>(sql, ...args);
  return row?.count || 0;
}

export async function getAssetById(id: number | string): Promise<Asset | null> {
  const row = await queryOne<Asset>(
    `SELECT a.*,
            COALESCE(a.contact_phone, u.phone) as contact_phone,
            COALESCE(a.contact_name, u.nickname) as contact_name,
            u.nickname as publisher_name, u.role as publisher_role, u.avatar_url as publisher_avatar
     FROM assets a LEFT JOIN users u ON a.user_id = u.id
     WHERE a.id = ? AND a.status = ?`,
    id, 'approved'
  );
  return row ? maskRow(row) : null;
}

export async function getHotAssets(limit: number = 6): Promise<Asset[]> {
  return maskAssets(await query<Asset>(
    'SELECT a.*, u.nickname as publisher_name, u.role as publisher_role FROM assets a LEFT JOIN users u ON a.user_id = u.id WHERE a.status = ? ORDER BY a.featured DESC, a.views DESC LIMIT ?',
    'approved', limit
  ));
}

export async function getFeaturedAssets(limit: number = 6): Promise<Asset[]> {
  return maskAssets(await query<Asset>(
    'SELECT a.*, u.nickname as publisher_name, u.role as publisher_role FROM assets a LEFT JOIN users u ON a.user_id = u.id WHERE a.status = ? AND a.featured = 1 ORDER BY a.views DESC LIMIT ?',
    'approved', limit
  ));
}

export async function getAssetsBySource(sourceType: string, limit: number = 6): Promise<Asset[]> {
  return maskAssets(await query<Asset>(
    'SELECT a.*, u.nickname as publisher_name, u.role as publisher_role FROM assets a LEFT JOIN users u ON a.user_id = u.id WHERE a.status = ? AND a.source_type = ? ORDER BY a.featured DESC, a.created_at DESC LIMIT ?',
    'approved', sourceType, limit
  ));
}

export async function getLatestAssets(limit: number = 6): Promise<Asset[]> {
  return maskAssets(await query<Asset>(
    'SELECT a.*, u.nickname as publisher_name, u.role as publisher_role FROM assets a LEFT JOIN users u ON a.user_id = u.id WHERE a.status = ? ORDER BY a.featured DESC, a.created_at DESC LIMIT ?',
    'approved', limit
  ));
}

export async function getAssetsByProvince(province: string, limit: number = 20): Promise<Asset[]> {
  return maskAssets(await query<Asset>(
    'SELECT a.*, u.nickname as publisher_name, u.role as publisher_role FROM assets a LEFT JOIN users u ON a.user_id = u.id WHERE a.status = ? AND a.province = ? ORDER BY a.featured DESC, a.views DESC LIMIT ?',
    'approved', province, limit
  ));
}

export async function getAssetStats(): Promise<{
  total: number;
  todayNew: number;
  pending: number;
}> {
  const row = await queryOne<{ total: number; today_new: number; pending: number }>(
    `SELECT
       COUNT(*) as total,
       SUM(CASE WHEN date(created_at) = date('now') THEN 1 ELSE 0 END) as today_new,
       SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
     FROM assets`
  );
  return {
    total: row?.total || 0,
    todayNew: row?.today_new || 0,
    pending: row?.pending || 0,
  };
}

export async function searchAssets(keyword: string, limit: number = 20): Promise<Asset[]> {
  // 先尝试 FTS5 全文搜索
  const ftsResults = await query<Asset>(
    `SELECT assets.* FROM assets
     JOIN assets_fts ON assets.id = assets_fts.rowid
     WHERE assets.status = ? AND assets_fts MATCH ?
     ORDER BY assets.featured DESC, assets.views DESC LIMIT ?`,
    'approved', keyword, limit
  ).catch(() => [] as Asset[]);

  if (ftsResults.length > 0) return maskAssets(ftsResults);

  // FTS5 无结果时，用 LIKE 全字段模糊搜索
  const likePattern = `%${keyword}%`;
  return maskAssets(await query<Asset>(
    `SELECT a.*, u.nickname as publisher_name, u.role as publisher_role
     FROM assets a LEFT JOIN users u ON a.user_id = u.id
     WHERE a.status = ? AND (
       a.asset_code LIKE ? OR a.title LIKE ? OR a.description LIKE ?
       OR a.location LIKE ? OR a.province LIKE ? OR a.city LIKE ?
       OR a.district LIKE ? OR a.address LIKE ? OR a.asset_type LIKE ?
       OR a.contact_name LIKE ?
     )
     ORDER BY a.featured DESC, a.views DESC LIMIT ?`,
    'approved',
    likePattern, likePattern, likePattern,
    likePattern, likePattern, likePattern,
    likePattern, likePattern, likePattern,
    likePattern, limit
  ));
}

export async function incrementViews(id: number | string): Promise<void> {
  await queryOne('UPDATE assets SET views = views + 1 WHERE id = ?', id);
}
