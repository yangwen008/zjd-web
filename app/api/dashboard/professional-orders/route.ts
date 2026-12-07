export const runtime = 'edge';
import { NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';

const PROVIDER_TRANSITIONS: Record<string, string[]> = {
  pending: ['accepted', 'rejected'],
  accepted: ['completed', 'cancelled'],
};

function statusLabel(status: string): string {
  return {
    pending: '待接单',
    accepted: '已接单',
    rejected: '已拒绝',
    completed: '已完成',
    cancelled: '已取消',
  }[status] || status;
}

export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });

    const providerRows = await query<{ id: number }>(
      'SELECT id FROM professionals WHERE user_id = ?',
      user.id
    );
    const providerIds = providerRows.map((row) => row.id);

    const providerPlaceholders = providerIds.length > 0
      ? providerIds.map(() => '?').join(',')
      : '0';

    const rows = await query<any>(
      `SELECT po.*, p.name AS professional_name, p.prof_type, p.user_id AS provider_user_id
       FROM professional_orders po
       JOIN professionals p ON p.id = po.professional_id
       WHERE po.user_id = ? OR po.professional_id IN (${providerPlaceholders})
       ORDER BY po.created_at DESC
       LIMIT 100`,
      user.id,
      ...providerIds
    );

    const data = rows.map((row) => ({
      ...row,
      viewer_role: row.user_id === user.id ? 'customer' : 'provider',
      status_label: statusLabel(row.status),
    }));

    return NextResponse.json({ success: true, data, providerIds });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });

    const body = await request.json() as { id?: number; status?: string };
    if (!body.id || !body.status) {
      return NextResponse.json({ success: false, error: '缺少订单ID或状态' }, { status: 400 });
    }

    const order = await queryOne<any>(
      `SELECT po.*, p.user_id AS provider_user_id
       FROM professional_orders po
       JOIN professionals p ON p.id = po.professional_id
       WHERE po.id = ?`,
      body.id
    );
    if (!order) return NextResponse.json({ success: false, error: '订单不存在' }, { status: 404 });

    const isAdmin = ['admin', 'superadmin'].includes(user.role);
    if (order.provider_user_id !== user.id && !isAdmin) {
      return NextResponse.json({ success: false, error: '无权操作该订单' }, { status: 403 });
    }

    const allowed = PROVIDER_TRANSITIONS[order.status] || [];
    if (!allowed.includes(body.status)) {
      return NextResponse.json({ success: false, error: `当前状态不允许变更为${statusLabel(body.status)}` }, { status: 400 });
    }

    await execute(
      'UPDATE professional_orders SET status = ?, updated_at = datetime("now") WHERE id = ?',
      body.status,
      body.id
    );

    return NextResponse.json({ success: true, message: '订单状态已更新' });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });

    const body = await request.json() as { id?: number; rating?: number; text?: string };
    if (!body.id) return NextResponse.json({ success: false, error: '缺少订单ID' }, { status: 400 });

    const order = await queryOne<any>(
      `SELECT po.*, p.user_id AS provider_user_id
       FROM professional_orders po
       JOIN professionals p ON p.id = po.professional_id
       WHERE po.id = ?`,
      body.id
    );
    if (!order) return NextResponse.json({ success: false, error: '订单不存在' }, { status: 404 });
    if (order.user_id !== user.id) {
      return NextResponse.json({ success: false, error: '只能评价自己的订单' }, { status: 403 });
    }
    if (order.status !== 'completed') {
      return NextResponse.json({ success: false, error: '订单完成后才能评价' }, { status: 400 });
    }
    if (order.review_rating !== null) {
      return NextResponse.json({ success: false, error: '该订单已评价' }, { status: 400 });
    }

    const rating = Math.min(5, Math.max(1, parseInt(String(body.rating || 5), 10) || 5));
    const text = String(body.text || '').slice(0, 500);

    await execute(
      'UPDATE professional_orders SET review_rating = ?, review_text = ?, updated_at = datetime("now") WHERE id = ?',
      rating,
      text || null,
      body.id
    );

    const stats = await queryOne<{ avg: number; count: number }>(
      `SELECT AVG(review_rating) AS avg, COUNT(*) AS count
       FROM professional_orders
       WHERE professional_id = ? AND review_rating IS NOT NULL`,
      order.professional_id
    );
    await execute(
      'UPDATE professionals SET rating = ?, review_count = ?, updated_at = datetime("now") WHERE id = ?',
      Math.round((stats?.avg || 0) * 10) / 10,
      stats?.count || 0,
      order.professional_id
    );

    return NextResponse.json({ success: true, message: '评价已提交' });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
