export const runtime = 'edge';
import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';

export async function GET(request: Request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });

    // 所有发布者都按资产归属查看收到的线索，不能用角色判断，否则普通用户身份的发布者看不到预约
    const results = await query(
      `SELECT l.id, l.asset_id, l.unlock_type, l.notes, l.status, l.created_at,
              a.title as asset_title,
              u.nickname as user_nickname,
              ap.id as appointment_id, ap.status as appointment_status
       FROM leads l
       INNER JOIN assets a ON l.asset_id = a.id
       LEFT JOIN users u ON l.user_id = u.id
       LEFT JOIN appointments ap ON ap.id = (
         SELECT latest.id FROM appointments latest
         WHERE latest.asset_id = l.asset_id AND latest.user_id = l.user_id
         ORDER BY latest.created_at DESC, latest.id DESC LIMIT 1
       )
       WHERE a.user_id = ?
       ORDER BY l.created_at DESC LIMIT 50`,
      user.id
    );
    return NextResponse.json({ success: true, data: results });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
