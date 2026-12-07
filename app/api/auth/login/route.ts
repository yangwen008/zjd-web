export const runtime = 'edge';
import { NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { hashPassword, verifyPassword, isLegacyHash, createSession, checkLoginAttempts, recordLoginAttempt, logLoginEvent, validatePassword, type User } from '@/lib/auth';
import { execute } from '@/lib/db';
import { checkAndEnforceRateLimit } from '@/lib/rate-limit';

export async function POST(request: Request) {
  try {
    await checkAndEnforceRateLimit('auth.login', request);
    const { phone, password } = await request.json() as { phone: string; password: string };
    const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';
    const userAgent = request.headers.get('user-agent') || '';

    if (!phone || !password) {
      return NextResponse.json({ success: false, error: '手机号和密码不能为空' }, { status: 400 });
    }

    const attemptCheck = await checkLoginAttempts(phone);
    if (!attemptCheck.allowed) {
      await logLoginEvent({ phone, success: false, ip, userAgent, reason: '账号已锁定' });
      return NextResponse.json({ success: false, error: '登录失败次数过多，账号已锁定30分钟' }, { status: 429 });
    }

    const user = await queryOne<User>('SELECT * FROM users WHERE phone = ?', phone);
    if (!user) {
      await recordLoginAttempt(phone, false);
      await logLoginEvent({ phone, success: false, ip, userAgent, reason: '用户不存在' });
      return NextResponse.json({ success: false, error: '手机号或密码错误' }, { status: 401 });
    }

    if (!user.password_hash) {
      await recordLoginAttempt(phone, false);
      await logLoginEvent({ phone, userId: user.id, success: false, ip, userAgent, reason: '未设置密码' });
      return NextResponse.json({ success: false, error: '该账号未设置密码，请使用微信登录' }, { status: 401 });
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      await recordLoginAttempt(phone, false);
      await logLoginEvent({ phone, userId: user.id, success: false, ip, userAgent, reason: '密码错误' });
      return NextResponse.json({ success: false, error: `手机号或密码错误（剩余${attemptCheck.remaining - 1}次机会）` }, { status: 401 });
    }

    // 旧 SHA-256 哈希自动升级为 PBKDF2
    if (isLegacyHash(user.password_hash)) {
      try {
        const newHash = await hashPassword(password);
        await execute('UPDATE users SET password_hash = ? WHERE id = ?', newHash, user.id);
      } catch (e) { console.warn('Password hash upgrade failed:', e); }
    }

    if (user.status === 'banned') {
      await logLoginEvent({ phone, userId: user.id, success: false, ip, userAgent, reason: '账号已封禁' });
      return NextResponse.json({ success: false, error: '账号已被封禁，请联系管理员' }, { status: 403 });
    }

    if (user.status === 'pending') {
      await logLoginEvent({ phone, userId: user.id, success: false, ip, userAgent, reason: '账号待审核' });
      return NextResponse.json({ success: false, error: '账号正在审核中，请耐心等待', pending: true }, { status: 403 });
    }

    await recordLoginAttempt(phone, true);
    const sessionId = await createSession(user.id);
    await logLoginEvent({ phone, userId: user.id, success: true, ip, userAgent });

    const res = NextResponse.json({
      success: true,
      token: sessionId,
      user: { id: user.id, nickname: user.nickname, role: user.role, avatar_url: user.avatar_url },
    });
    res.cookies.set('user_session', sessionId, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      maxAge: 7 * 86400,
      path: '/',
    });
    // 前端可读登录标记（不含敏感信息），供 Navbar 免请求判断登录态
    res.cookies.set('zjd_auth', '1', { httpOnly: false, secure: true, sameSite: 'lax', maxAge: 7 * 86400, path: '/' });
    return res;
  } catch (error: any) {
    if (error.message?.includes('Rate limit')) {
      return NextResponse.json({ success: false, error: '操作过于频繁，请稍后再试' }, { status: 429 });
    }
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
