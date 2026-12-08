export const runtime = 'edge';

import { NextResponse } from 'next/server';
import { getOpenOAuthToken } from '@/lib/wechat';
import { createSession, getUserFromRequest } from '@/lib/auth';
import { resolveOrCreateUser, bindIdentityToUser, IdentityConflictError, type ResolvedUser } from '@/lib/user-identity';

/**
 * POST /api/auth/wx/open-login
 * 微信开放平台网页登录（PC 扫码）
 * body: { code: string, redirect?: string, mode?: string }
 * mode=bind 时把微信身份绑定到当前登录账号，不新建/切换账号
 */
export async function POST(request: Request) {
  try {
    const { code, redirect = '/', mode = '' } = await request.json() as { code: string; redirect?: string; mode?: string };

    if (!code) {
      return NextResponse.json({ success: false, error: 'Missing code' }, { status: 400 });
    }

    const siteUrl = 'https://z.zjd.cn';

    // 1. 用 code 换 token（开放平台）
    const tokenData = await getOpenOAuthToken(code);

    // 2. 获取用户信息（直接调用微信API，不走代理）
    let wxUser = null;
    try {
      const userInfoRes = await fetch(`https://api.weixin.qq.com/sns/userinfo?access_token=${tokenData.access_token}&openid=${tokenData.openid}&lang=zh_CN`);
      const userInfoData = await userInfoRes.json() as any;
      if (!userInfoData.errcode) {
        wxUser = userInfoData;
      }
    } catch {}

    // 2.5 绑定模式：只绑定到当前登录账号，不登录/不新建账号
    if (mode === 'bind') {
      const current = await getUserFromRequest(request);
      if (!current) {
        return NextResponse.json({ success: false, error: '请先登录后再绑定微信' }, { status: 401 });
      }
      try {
        await bindIdentityToUser(current.id, {
          provider: 'open',
          openid: tokenData.openid,
          unionid: tokenData.unionid || null,
          nickname: wxUser?.nickname || null,
          avatar: wxUser?.headimgurl || null,
        });
      } catch (e) {
        if (e instanceof IdentityConflictError) {
          return NextResponse.json({ success: false, error: e.message }, { status: 409 });
        }
        throw e;
      }
      return NextResponse.json({
        success: true,
        bound: true,
        message: '微信绑定成功',
        redirect,
      });
    }

    // 3. PC 身份解析：本应用 openid → 历史字段 → PC 侧 unionid → 新建
    let user: ResolvedUser;
    try {
      user = await resolveOrCreateUser({
        provider: 'open',
        openid: tokenData.openid,
        unionid: tokenData.unionid || null,
        nickname: wxUser?.nickname || null,
        avatar: wxUser?.headimgurl || null,
      });
    } catch (e) {
      if (e instanceof IdentityConflictError) {
        return NextResponse.json({ success: false, error: e.message }, { status: 409 });
      }
      throw e;
    }

    if (user.status === 'banned') {
      return NextResponse.json({ success: false, error: '账号已被封禁' }, { status: 403 });
    }

    // 5. 创建 session
    const sessionId = await createSession(user.id);

    const res = NextResponse.json({
      success: true,
      user: { id: user.id, nickname: user.nickname, role: user.role },
      redirect,
    });

    res.cookies.set('user_session', sessionId, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 7 * 86400,
      path: '/',
    });
    // 前端可读登录标记（不含敏感信息），供 Navbar 免请求判断登录态
    res.cookies.set('zjd_auth', '1', { httpOnly: false, secure: true, sameSite: 'lax', maxAge: 7 * 86400, path: '/' });

    return res;
  } catch (error: any) {
    console.error('WeChat Open Platform login error:', error);
    return NextResponse.json({ success: false, error: error.message || '微信登录失败' }, { status: 500 });
  }
}
