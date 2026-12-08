export const runtime = 'edge';

import { NextResponse } from 'next/server';
import { getOAuthToken, getWxUserInfo } from '@/lib/wechat';
import { createSession, getUserFromRequest } from '@/lib/auth';
import { resolveOrCreateUser, bindIdentityToUser, IdentityConflictError, type ResolvedUser } from '@/lib/user-identity';

/**
 * GET /api/auth/wx/callback
 * 微信 OAuth 回调处理
 * - 用 code 换 token + openid + 用户信息
 * - 按公众号 openid / PC 侧 unionid 匹配已有账号
 * - 没有 → 自动注册新用户（小程序账号保持独立，不跨端并号）
 * - 写入 session cookie，跳转回原页面
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const redirect = searchParams.get('redirect') || '/';
  const mode = searchParams.get('mode') || '';

  if (!code) {
    return NextResponse.json({ success: false, error: 'Missing code parameter' }, { status: 400 });
  }

  const siteUrl = 'https://z.zjd.cn';

  try {
    // 1. 用 code 换 token
    const tokenData = await getOAuthToken(code);

    // 2. 获取用户信息
    let wxUser;
    try {
      wxUser = await getWxUserInfo(tokenData.access_token, tokenData.openid);
    } catch {
      // snsapi_base 模式下拿不到用户信息，只有 openid
      wxUser = null;
    }

    // 2.5 注册模式：只获取微信数据，跳回注册页继续填资料
    if (mode === 'register') {
      const nickname = wxUser?.nickname || '';
      const avatar = wxUser?.headimgurl || '';
      const openid = tokenData.openid;
      const registerUrl = `/register?wx=1&openid=${encodeURIComponent(openid)}&nickname=${encodeURIComponent(nickname)}&avatar=${encodeURIComponent(avatar)}`;
      return NextResponse.redirect(`${siteUrl}${registerUrl}`);
    }

    // 2.6 绑定模式：把公众号微信身份绑定到当前登录账号，不切换账号
    if (mode === 'bind') {
      const current = await getUserFromRequest(request);
      if (!current) {
        return NextResponse.redirect(`${siteUrl}/login?error=${encodeURIComponent('请先登录后再绑定微信')}`);
      }
      try {
        await bindIdentityToUser(current.id, {
          provider: 'gzh',
          openid: tokenData.openid,
          unionid: tokenData.unionid || null,
          nickname: wxUser?.nickname || null,
          avatar: wxUser?.headimgurl || null,
        });
      } catch (e) {
        if (e instanceof IdentityConflictError) {
          const sep = redirect.includes('?') ? '&' : '?';
          return NextResponse.redirect(`${siteUrl}${redirect}${sep}bind_error=${encodeURIComponent(e.message)}`);
        }
        throw e;
      }
      const sep = redirect.includes('?') ? '&' : '?';
      return NextResponse.redirect(`${siteUrl}${redirect}${sep}wx=bound`);
    }

    // 3. PC 身份解析：本应用 openid → 历史字段 → PC 侧 unionid → 新建
    let user: ResolvedUser;
    try {
      user = await resolveOrCreateUser({
        provider: 'gzh',
        openid: tokenData.openid,
        unionid: tokenData.unionid || null,
        nickname: wxUser?.nickname || null,
        avatar: wxUser?.headimgurl || null,
      });
    } catch (e) {
      if (e instanceof IdentityConflictError) {
        return NextResponse.redirect(`${siteUrl}/login?error=${encodeURIComponent(e.message)}`);
      }
      throw e;
    }

    // 5. 检查用户状态
    if (user.status === 'banned') {
      return NextResponse.redirect(`${siteUrl}/login?error=banned`);
    }

    // 6. 创建 session
    const sessionId = await createSession(user.id);

    // 7. 设置 cookie 并跳转
    const res = NextResponse.redirect(`${siteUrl}${redirect}`);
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
    console.error('WeChat OAuth callback error:', error);
    // 直接返回错误页面，方便调试
    const errMsg = error?.message || 'unknown';
    return new Response(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>微信登录失败</title></head>
       <body style="font-family:sans-serif;padding:40px;text-align:center">
         <h1>❌ 微信登录失败</h1>
         <p style="color:#666">错误信息：${errMsg}</p>
         <p style="color:#999;font-size:12px">Code: ${code}</p>
         <a href="/login" style="color:#1a4731">← 返回登录页</a>
       </body></html>`,
      { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}
