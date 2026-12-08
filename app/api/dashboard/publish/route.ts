export const runtime = 'edge';
import { NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';
import { getEffectiveRoles } from '@/lib/account-group';
import { encryptPhone } from '@/lib/phone-crypto';
import { getDefaultUnits } from '@/lib/asset-config';

function normalizeImages(images: unknown): string {
  if (!images) return '[]';
  if (Array.isArray(images)) {
    return JSON.stringify(images.filter(Boolean));
  }
  if (typeof images === 'string') {
    if (images.trim().startsWith('[')) return images;
    const urls = images.split(',').map((u) => u.trim()).filter(Boolean);
    return JSON.stringify(urls);
  }
  return '[]';
}

export async function POST(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });
    }

    // ✅ 修复点：加上 : any，解决 TypeScript 类型报错
    const body: any = await request.json();
    const { target } = body as { target: string };

    // ==========================================
    // 分支 1：发布普通资产 (user / broker / village_org)
    // ==========================================
    if (target === 'asset') {
      // 1. 校验必填项
      if (!body.title || !body.province || !body.area_mu) {
        return NextResponse.json({ success: false, error: '标题、省份、面积为必填项' }, { status: 400 });
      }

      // 2. 处理可选字段，undefined/空字符串 → null
      const price_year = body.price_year ? parseFloat(body.price_year) : null;
      const price_total = body.price_total ? parseFloat(body.price_total) : null;
      // 单位按资产类型推导（前端会传，爬虫/导入等不传时兜底保证口径正确）
      const _du = getDefaultUnits(body.asset_type);
      const area_unit = body.area_unit || _du.area_unit;
      const price_unit = body.price_unit || _du.price_unit;
      const lease_years = body.lease_years ? parseInt(body.lease_years) : null;
      const gps_lat = body.gps_lat ? parseFloat(body.gps_lat) : null;
      const gps_lng = body.gps_lng ? parseFloat(body.gps_lng) : null;

      // 3. 拼接 location 字段（省+市+区+详细地址）
      const location = [body.province, body.city, body.district, body.address].filter(Boolean).join('');

      // 4. 处理图片（兼容数组、JSON 数组字符串和逗号分隔字符串）
      const imagesJson = normalizeImages(body.images);

      // 5. 视频URL
      const video_url = body.video_url || null;

      // 5.5 基建详情JSON
      const infra_details = body.infra_details || null;

      // 5.6 确权状态
      const certification = body.certification || 'uncertified';

      // 5.7 流转方式
      const transfer_type = body.transfer_type || 'lease';

      // 6. source_type 按有效角色动态设置（兼容账号组与多角色申请）
      const effectiveRoles = await getEffectiveRoles(user.id);
      let sourceType = 'ugc';
      if (effectiveRoles.some((r) => r === 'admin' || r === 'superadmin')) {
        sourceType = body.source_type || 'official';
      } else if (effectiveRoles.includes('village_org')) {
        sourceType = 'village';
      }

      // 7. 参投设置
      const invest_enabled = body.invest_enabled ? 1 : 0;
      const invest_total_shares = body.invest_total_shares ? parseInt(body.invest_total_shares) : null;
      const invest_share_price = body.invest_share_price ? parseFloat(body.invest_share_price) : null;
      const invest_min_shares = body.invest_min_shares ? parseInt(body.invest_min_shares) : 1;

      // 8. 生成资产编号
      const { generateAssetCodeFromDB } = await import('@/lib/pinyin');
      const assetCode = await generateAssetCodeFromDB(body.province || '', body.city || null, body.district || null, 'asset');

      // 9. 执行插入
      await execute(
        `INSERT INTO assets
        (title, description, location, province, city, district, address, area_mu, area_unit, price_year, price_unit, price_total, lease_years,
         asset_type, source_type, images, video_url, infra_details, transport_info, cert_info, certification, transfer_type, gps_lat, gps_lng, contact_name, contact_phone,
         invest_enabled, invest_total_shares, invest_share_price, invest_min_shares,
         user_id, asset_code, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'), datetime('now'))`,
        body.title,
        body.description || '',
        location,
        body.province,
        body.city || '',
        body.district || '',
        body.address || '',
        parseFloat(body.area_mu),
        area_unit,
        price_year,
        price_unit,
        price_total,
        lease_years,
        body.asset_type || '耕地',
        sourceType,
        imagesJson,
        video_url,
        infra_details,
        body.transport_info ? JSON.stringify(body.transport_info) : null,
        body.cert_info ? JSON.stringify(body.cert_info) : null,
        certification,
        transfer_type,
        gps_lat,
        gps_lng,
        body.contact_name || '',
        await encryptPhone(body.contact_phone || ''),
        invest_enabled,
        invest_total_shares,
        invest_share_price,
        invest_min_shares,
        user.id,
        assetCode,
      );

      return NextResponse.json({ success: true, message: '发布成功，等待审核' });
    }

    // ==========================================
    // 分支 2：发布大宗路演项目 (project_publisher / admin / superadmin)
    // ==========================================
    if (target === 'bulk_project') {
      // 权限校验（按有效角色：当前账号 + 已审批角色 + 关联账号业务角色）
      const allowedRoles = ['project_publisher', 'admin', 'superadmin'];
      const effectiveRoles = await getEffectiveRoles(user.id);
      if (!allowedRoles.some((r) => effectiveRoles.includes(r))) {
        return NextResponse.json({ success: false, error: '无权发布大宗项目' }, { status: 403 });
      }

      if (!body.title || !body.province) {
        return NextResponse.json({ success: false, error: '标题和省份为必填项' }, { status: 400 });
      }

      const location = [body.province, body.city, body.district, body.location].filter(Boolean).join('');

      // 自动生成编号（地理位置+序号格式）
      let code = body.code;
      if (!code) {
        const { generateAssetCodeFromDB } = await import('@/lib/pinyin');
        code = await generateAssetCodeFromDB(body.province || '', body.city || null, body.district || null, 'bulk');
      }

      const imagesJson = normalizeImages(body.images);

      const invest_enabled = body.invest_enabled ? 1 : 0;
      const invest_total_shares = body.invest_total_shares ? parseInt(body.invest_total_shares) : null;
      const invest_share_price = body.invest_share_price ? parseFloat(body.invest_share_price) : null;
      const invest_min_shares = body.invest_min_shares ? parseInt(body.invest_min_shares) : 1;

      await execute(
        `INSERT INTO bulk_projects
        (title, code, description, location, province, city, district, area_mu, area_sqm, price_total, price_start,
         yield_rate, lease_years, certification, transfer_type, planning_use, images, video_url, commercial_plan, commercial_plan_doc, cert_doc_url, infra_details, transport_info, cert_info, gps_lat, gps_lng,
         contact_name, contact_phone,
         invest_enabled, invest_total_shares, invest_share_price, invest_min_shares,
         user_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'), datetime('now'))`,
        body.title,
        code || null,
        body.description || '',
        location,
        body.province,
        body.city || '',
        body.district || '',
        body.area_mu ? parseFloat(body.area_mu) : null,
        body.area_sqm ? parseFloat(body.area_sqm) : null,
        body.price_total ? parseFloat(body.price_total) : null,
        body.price_start ? parseFloat(body.price_start) : null,
        body.yield_rate ? parseFloat(body.yield_rate) : null,
        body.lease_years ? parseInt(body.lease_years) : null,
        body.certification || 'uncertified',
        body.transfer_type || 'lease',
        body.planning_use || null,
        imagesJson,
        body.video_url || null,
        body.commercial_plan || null,
        body.commercial_plan_doc || null,
        body.cert_doc_url || null,
        body.infra_details || null,
        body.transport_info ? JSON.stringify(body.transport_info) : null,
        body.cert_info ? JSON.stringify(body.cert_info) : null,
        body.gps_lat ? parseFloat(body.gps_lat) : null,
        body.gps_lng ? parseFloat(body.gps_lng) : null,
        body.contact_name || '',
        await encryptPhone(body.contact_phone || ''),
        invest_enabled,
        invest_total_shares,
        invest_share_price,
        invest_min_shares,
        user.id,
      );

      return NextResponse.json({ success: true, message: '大宗项目发布成功，等待审核' });
    }

    return NextResponse.json({ success: false, error: '未知的发布类型' }, { status: 400 });

  } catch (error: any) {
    console.error('Publish error:', error);
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
