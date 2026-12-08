export const runtime = 'edge';

import { NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';
import { getAccountGroup } from '@/lib/account-group';
import { APPLICABLE_ROLES, ROLE_LABELS } from '@/lib/roles';

/**
 * GET /api/auth/role-apply
 * 我的角色申请记录 + 当前还可申请的角色
 */
export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });

    const applications = await query<{
      id: number;
      role: string;
      status: string;
      apply_reason: string | null;
      review_note: string | null;
      created_at: string;
      reviewed_at: string | null;
    }>(
      `SELECT id, role, status, apply_reason, review_note, created_at, reviewed_at
       FROM user_roles WHERE user_id = ? ORDER BY created_at DESC`,
      user.id
    );

    const effectiveRoles = (await getAccountGroup(user.id)).effective_roles;

    const pendingRoles = new Set(
      applications.filter((a) => a.status === 'pending').map((a) => a.role)
    );
    const available = APPLICABLE_ROLES.filter(
      (role) => !effectiveRoles.includes(role) && !pendingRoles.has(role)
    );

    return NextResponse.json({
      success: true,
      applications: applications.map((a) => ({
        ...a,
        role_label: ROLE_LABELS[a.role] || a.role,
      })),
      effective_roles: effectiveRoles,
      available_roles: available.map((role) => ({
        role,
        label: ROLE_LABELS[role] || role,
      })),
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

/**
 * POST /api/auth/role-apply
 * body: { role: string, reason?: string }
 * 提交角色申请，等待管理员审核；通过后角色叠加到 user_roles，不改主角色
 */
export async function POST(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });

    const body = await request.json() as { role?: string; reason?: string };
    const role = (body.role || '').trim();
    const reason = (body.reason || '').trim();

    if (!(APPLICABLE_ROLES as readonly string[]).includes(role)) {
      return NextResponse.json({ success: false, error: '不支持申请该角色' }, { status: 400 });
    }
    if (reason.length > 300) {
      return NextResponse.json({ success: false, error: '申请理由不能超过 300 字' }, { status: 400 });
    }

    const effectiveRoles = (await getAccountGroup(user.id)).effective_roles;
    if (effectiveRoles.includes(role)) {
      return NextResponse.json({ success: false, error: '您已具备该角色能力' }, { status: 400 });
    }

    const existing = await queryOne<{ id: number; status: string }>(
      'SELECT id, status FROM user_roles WHERE user_id = ? AND role = ?',
      user.id, role
    );

    if (existing) {
      if (existing.status === 'pending') {
        return NextResponse.json({ success: false, error: '该角色申请正在审核中' }, { status: 400 });
      }
      if (existing.status === 'approved') {
        return NextResponse.json({ success: false, error: '您已具备该角色能力' }, { status: 400 });
      }
      // 被拒绝后允许重新申请
      await execute(
        `UPDATE user_roles
         SET status = 'pending', apply_reason = ?, review_note = NULL, reviewer_id = NULL,
             reviewed_at = NULL, updated_at = datetime('now')
         WHERE id = ?`,
        reason || null, existing.id
      );
    } else {
      await execute(
        `INSERT INTO user_roles (user_id, role, status, apply_reason, created_at, updated_at)
         VALUES (?, ?, 'pending', ?, datetime('now'), datetime('now'))`,
        user.id, role, reason || null
      );
    }

    return NextResponse.json({
      success: true,
      message: `已提交「${ROLE_LABELS[role] || role}」角色申请，请等待管理员审核`,
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
