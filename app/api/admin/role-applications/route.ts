export const runtime = 'edge';

import { NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';
import { ROLE_LABELS } from '@/lib/roles';

/**
 * 管理员角色申请审核
 * GET  /api/admin/role-applications?status=pending
 * POST /api/admin/role-applications  { id, action: 'approve' | 'reject', note? }
 *
 * 审核只改 user_roles，不改 users.role，保证主角色与附加角色并存。
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || 'pending';
    const limit = Math.min(parseInt(searchParams.get('limit') || '100'), 200);

    const rows = await query<{
      id: number;
      user_id: number;
      role: string;
      status: string;
      apply_reason: string | null;
      review_note: string | null;
      created_at: string;
      reviewed_at: string | null;
      nickname: string | null;
      phone: string | null;
      current_role: string;
    }>(
      `SELECT ur.id, ur.user_id, ur.role, ur.status, ur.apply_reason, ur.review_note,
              ur.created_at, ur.reviewed_at, u.nickname, u.phone, u.role AS current_role
       FROM user_roles ur
       JOIN users u ON u.id = ur.user_id
       WHERE ur.status = ?
       ORDER BY ur.created_at ASC
       LIMIT ?`,
      status, limit
    );

    return NextResponse.json({
      success: true,
      data: rows.map((row) => ({
        ...row,
        role_label: ROLE_LABELS[row.role] || row.role,
        current_role_label: ROLE_LABELS[row.current_role] || row.current_role,
      })),
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { id?: number; action?: string; note?: string };
    const id = Number(body.id);
    const action = body.action;
    const note = (body.note || '').trim();

    if (!id || (action !== 'approve' && action !== 'reject')) {
      return NextResponse.json({ success: false, error: '参数不正确' }, { status: 400 });
    }

    const application = await queryOne<{ id: number; status: string; role: string }>(
      'SELECT id, status, role FROM user_roles WHERE id = ?',
      id
    );
    if (!application) {
      return NextResponse.json({ success: false, error: '申请记录不存在' }, { status: 404 });
    }
    if (application.status !== 'pending') {
      return NextResponse.json({ success: false, error: '该申请已处理' }, { status: 400 });
    }

    await execute(
      `UPDATE user_roles
       SET status = ?, review_note = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`,
      action === 'approve' ? 'approved' : 'rejected',
      note || null,
      id
    );

    return NextResponse.json({
      success: true,
      message: action === 'approve'
        ? `已通过「${ROLE_LABELS[application.role] || application.role}」申请`
        : '已拒绝该角色申请',
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
