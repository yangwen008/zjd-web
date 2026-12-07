export const runtime = 'edge';

import { NextResponse } from 'next/server';
import { queryOne, execute, query } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';

/**
 * POST /api/appointments
 * 创建预约带看
 */
export async function POST(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ success: false, error: '请先登录' }, { status: 401 });
    }

    const body = await request.json() as {
      assetId: number;
      contactName: string;
      contactPhone: string;
      notes?: string;
    };

    const { assetId, contactName, contactPhone, notes } = body;

    if (!assetId || !contactName || !contactPhone) {
      return NextResponse.json({ success: false, error: '资产ID、姓名、电话为必填' }, { status: 400 });
    }

    if (!/^1[3-9]\d{9}$/.test(contactPhone)) {
      return NextResponse.json({ success: false, error: '手机号格式不正确' }, { status: 400 });
    }

    // 检查资产是否存在
    const asset = await queryOne<{ id: number; user_id: number; title: string }>(
      'SELECT id, user_id, title FROM assets WHERE id = ? AND status = ?',
      assetId, 'approved'
    );
    if (!asset) {
      return NextResponse.json({ success: false, error: '资产不存在或未上架' }, { status: 404 });
    }

    // 不能预约自己的资产
    if (asset.user_id === user.id) {
      return NextResponse.json({ success: false, error: '不能预约自己发布的资产' }, { status: 400 });
    }

    // 检查是否已预约
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM appointments WHERE asset_id = ? AND user_id = ?',
      assetId, user.id
    );
    if (existing) {
      return NextResponse.json({ success: false, error: '您已预约过该资产' }, { status: 409 });
    }

    // 1. 创建预约记录
    const result = await execute(
      `INSERT INTO appointments (asset_id, user_id, contact_name, contact_phone, notes, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'pending', datetime('now'), datetime('now'))`,
      assetId, user.id, contactName, contactPhone, notes || null
    );

    // 2. 同时写入线索表（让资产所有者在"我的线索"里看到）
    await execute(
      `INSERT INTO leads (asset_id, user_id, unlock_type, status, notes, created_at)
       VALUES (?, ?, 'appointment', 'new', ?, datetime('now'))`,
      assetId, user.id,
      JSON.stringify({ contact_name: contactName, contact_phone: contactPhone, notes })
    );

    // 3. 尝试推送模板消息给资产所有者（如果有的话）
    try {
      const owner = await queryOne<{ wx_openid: string }>(
        'SELECT wx_openid FROM users WHERE id = ? AND wx_openid IS NOT NULL',
        asset.user_id
      );
      if (owner?.wx_openid) {
        const { notifyAppointment } = await import('@/lib/wechat');
        const templateId = (process.env as Record<string, string>).WX_TEMPLATE_APPOINTMENT || '';
        const siteUrl = 'https://z.zjd.cn';
        if (templateId) {
          await notifyAppointment(owner.wx_openid, asset.title, contactName, contactPhone, assetId, siteUrl, templateId);
        }
      }
    } catch (e) {
      // 模板消息发送失败不影响预约
      console.warn('Appointment notification failed:', e);
    }

    return NextResponse.json({
      success: true,
      data: { id: result.meta?.last_row_id, status: 'pending' },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

/**
 * GET /api/appointments
 * - 带 assetId：查询当前用户是否已预约某资产（返回单条，H5 BookingButton 用）
 * - 不带 assetId：返回当前用户的全部预约列表（小程序消息页用，含 asset_title）
 */
export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const assetId = searchParams.get('assetId');
    const id = searchParams.get('id');

    // 单条详情：预约人和资源所有者均可查看，管理权限单独标识
    if (id) {
      const appointmentId = Number(id);
      if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
        return NextResponse.json({ success: false, error: '预约ID无效' }, { status: 400 });
      }
      const appointment = await queryOne<{
        id: number; asset_id: number; status: string; created_at: string; updated_at: string;
        contact_name: string; contact_phone: string; notes: string | null;
        requester_user_id: number; owner_user_id: number | null;
        asset_title: string | null; asset_province: string | null; asset_city: string | null; asset_district: string | null;
      }>(
        `SELECT ap.id, ap.asset_id, ap.status, ap.created_at, ap.updated_at,
                ap.contact_name, ap.contact_phone, ap.notes,
                ap.user_id as requester_user_id, a.user_id as owner_user_id,
                a.title as asset_title, a.province as asset_province,
                a.city as asset_city, a.district as asset_district
         FROM appointments ap
         LEFT JOIN assets a ON ap.asset_id = a.id
         WHERE ap.id = ? AND (ap.user_id = ? OR a.user_id = ?)`,
        appointmentId, user.id, user.id
      );
      if (!appointment) {
        return NextResponse.json({ success: false, error: '预约不存在或无权查看' }, { status: 404 });
      }
      return NextResponse.json({
        success: true,
        data: { ...appointment, can_manage: appointment.owner_user_id === user.id }
      });
    }

    // 列表模式：不带 assetId
    if (!assetId) {
      const list = await query<{
        id: number; status: string; created_at: string;
        asset_id: number; asset_title: string; contact_name: string | null; contact_phone: string | null;
      }>(
        `SELECT ap.id, ap.status, ap.created_at, ap.asset_id,
                a.title as asset_title, ap.contact_name, ap.contact_phone
         FROM appointments ap
         LEFT JOIN assets a ON ap.asset_id = a.id
         WHERE ap.user_id = ?
         ORDER BY ap.created_at DESC
         LIMIT 50`,
        user.id
      );
      return NextResponse.json({ success: true, data: list });
    }

    const appointment = await queryOne<{ id: number; status: string; created_at: string }>(
      'SELECT id, status, created_at FROM appointments WHERE asset_id = ? AND user_id = ?',
      parseInt(assetId), user.id
    );

    return NextResponse.json({
      success: true,
      data: appointment || null,
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

/**
 * PATCH /api/appointments
 * 资源所有者确认或取消待确认预约
 */
export async function PATCH(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ success: false, error: '请先登录' }, { status: 401 });
    }

    const body = await request.json() as { id?: number; action?: string };
    const appointmentId = Number(body.id);
    const status = body.action === 'confirm' ? 'confirmed' : body.action === 'cancel' ? 'cancelled' : null;
    if (!Number.isInteger(appointmentId) || appointmentId <= 0 || !status) {
      return NextResponse.json({ success: false, error: '预约ID或操作无效' }, { status: 400 });
    }

    const appointment = await queryOne<{ id: number; status: string }>(
      `SELECT ap.id, ap.status
       FROM appointments ap
       INNER JOIN assets a ON a.id = ap.asset_id
       WHERE ap.id = ? AND a.user_id = ?`,
      appointmentId, user.id
    );
    if (!appointment) {
      return NextResponse.json({ success: false, error: '预约不存在或无权操作' }, { status: 404 });
    }
    if (appointment.status !== 'pending') {
      return NextResponse.json({ success: false, error: '该预约已处理，请刷新查看' }, { status: 409 });
    }

    const result = await execute(
      `UPDATE appointments SET status = ?, updated_at = datetime('now')
       WHERE id = ? AND status = 'pending'`,
      status, appointmentId
    );
    if (!result.meta?.changes) {
      return NextResponse.json({ success: false, error: '预约状态已变化，请刷新重试' }, { status: 409 });
    }

    return NextResponse.json({ success: true, data: { id: appointmentId, status } });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

/**
 * DELETE /api/appointments?id=...
 * 删除当前用户自己的预约记录
 */
export async function DELETE(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ success: false, error: '请先登录' }, { status: 401 });
    }

    const appointmentId = Number(new URL(request.url).searchParams.get('id'));
    if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
      return NextResponse.json({ success: false, error: '预约ID无效' }, { status: 400 });
    }

    const result = await execute(
      'DELETE FROM appointments WHERE id = ? AND user_id = ?',
      appointmentId, user.id
    );
    if (!result.meta?.changes) {
      return NextResponse.json({ success: false, error: '预约不存在或无权删除' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
