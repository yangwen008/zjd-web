export const runtime = 'edge';
import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { getUserFromRequest, getUserPermissions } from '@/lib/auth';

function hasPermissionLike(permissions: string[], prefix: string, allowAdminRole: string): boolean {
  return permissions.some((p) => p === allowAdminRole || p.startsWith(prefix));
}

export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });

    const permissions = await getUserPermissions(user.id);
    const canRead = ['admin', 'superadmin'].includes(user.role) || hasPermissionLike(permissions, 'infra:read', 'infra:read');
    if (!canRead) return NextResponse.json({ success: false, error: '无权限查看基建数据' }, { status: 403 });

    const { searchParams } = new URL(request.url);
    const province = searchParams.get('province');
    const search = searchParams.get('search');

    let sql = 'SELECT * FROM infrastructure_ratings';
    const args: unknown[] = [];
    const conditions: string[] = [];
    if (province) { conditions.push('province = ?'); args.push(province); }
    if (search) {
      conditions.push('(region LIKE ? OR province LIKE ? OR city LIKE ?)');
      args.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (conditions.length > 0) sql += ' WHERE ' + conditions.join(' AND ');
    sql += ' ORDER BY updated_at DESC, signal_5g_ms ASC LIMIT 200';

    const data = await query(sql, ...args);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });

    const permissions = await getUserPermissions(user.id);
    const isAdmin = ['admin', 'superadmin'].includes(user.role);
    const body = await request.json() as Record<string, unknown>;
    const { action } = body;

    if (action === 'add') {
      const canCreate = isAdmin || hasPermissionLike(permissions, 'infra:create', 'infra:create');
      if (!canCreate) return NextResponse.json({ success: false, error: '无权限新增基建数据' }, { status: 403 });
      const { region, province, city, signal_5g_ms, hospital_min, grid_redundancy, overall_grade } = body;
      if (!region) return NextResponse.json({ success: false, error: '缺少地区名称' }, { status: 400 });
      const result = await execute(
        `INSERT INTO infrastructure_ratings (region, province, city, signal_5g_ms, hospital_min, grid_redundancy, overall_grade, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        region, province || null, city || null, Number(signal_5g_ms) || 0, Number(hospital_min) || 0, Number(grid_redundancy) || 0, overall_grade || 'B'
      );
      return NextResponse.json({ success: true, id: result.meta.last_row_id });
    }

    if (action === 'update') {
      const canUpdate = isAdmin || hasPermissionLike(permissions, 'infra:update', 'infra:update');
      if (!canUpdate) return NextResponse.json({ success: false, error: '无权限更新基建数据' }, { status: 403 });
      const { id, region, province, city, signal_5g_ms, hospital_min, grid_redundancy, overall_grade } = body;
      if (!id || !region) return NextResponse.json({ success: false, error: '缺少ID或地区名称' }, { status: 400 });
      await execute(
        `UPDATE infrastructure_ratings SET region=?, province=?, city=?, signal_5g_ms=?, hospital_min=?, grid_redundancy=?, overall_grade=?, updated_at=datetime('now') WHERE id=?`,
        region, province || null, city || null, Number(signal_5g_ms) || 0, Number(hospital_min) || 0, Number(grid_redundancy) || 0, overall_grade || 'B', id
      );
      return NextResponse.json({ success: true });
    }

    if (action === 'delete') {
      const canDelete = isAdmin;
      if (!canDelete) return NextResponse.json({ success: false, error: '仅管理员可删除基建数据' }, { status: 403 });
      const { id } = body as { id?: number };
      if (!id) return NextResponse.json({ success: false, error: '缺少ID' }, { status: 400 });
      await execute('DELETE FROM infrastructure_ratings WHERE id = ?', id);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, error: '未知操作' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
