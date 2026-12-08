export const runtime = 'edge';

import { NextResponse } from 'next/server';
import { getUserFromRequest, getUserPermissions, ROLE_LABELS } from '@/lib/auth';
import { getAccountGroupSafe } from '@/lib/account-group';

export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });
    }

    const [permissions, group] = await Promise.all([
      getUserPermissions(user.id),
      getAccountGroupSafe(user.id),
    ]);

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        nickname: user.nickname,
        phone: user.phone,
        role: user.role,
        role_label: ROLE_LABELS[user.role] || user.role,
        status: user.status,
        avatar_url: user.avatar_url,
        verified: user.verified,
        permissions,
        roles: group.effective_roles,
        capabilities: group.capabilities,
        linked_accounts: group.linked_accounts,
        has_multiple_accounts: group.has_multiple_accounts,
      },
    });
  } catch {
    return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });
  }
}
