import { queryOne, execute } from './db';

/**
 * 微信身份解析（每端账号独立，不跨端合并）
 *
 * 设计原则：
 * - user_identities 按 provider + openid 精确记录每一端身份
 * - 小程序账号独立：只按 provider='mini' + openid 匹配，不会因 unionid/手机号并入 PC 账号
 * - PC 侧（公众号 gzh / 网页扫码 open）通过 unionid 归到同一个 PC 账号
 * - 多个账号之间通过 unionid 组成「账号组」，能力在读取时合并，账号与业务数据不迁移
 * - 手机号只用于给当前账号补绑，不作为自动并号依据
 */

export type WxProvider = 'mini' | 'gzh' | 'open';

/** PC 侧可能命中同一账号的来源 */
const PC_PROVIDERS = "'gzh', 'open', 'wechat_legacy'";

export interface WxLoginInput {
  provider: WxProvider;
  openid: string;
  unionid?: string | null;
  phone?: string | null;
  nickname?: string | null;
  avatar?: string | null;
}

export interface ResolvedUser {
  id: number;
  nickname: string;
  role: string;
  status: string;
  avatar_url: string | null;
  phone: string | null;
}

export class IdentityConflictError extends Error {
  code: 'identity_owned';

  constructor(code: 'identity_owned', message: string) {
    super(message);
    this.code = code;
  }
}

const USER_FIELDS = 'id, nickname, role, status, avatar_url, phone';

async function findUserById(id: number): Promise<ResolvedUser | null> {
  return queryOne<ResolvedUser>(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, id);
}

async function findUserByProviderOpenid(provider: WxProvider, openid: string): Promise<ResolvedUser | null> {
  const identity = await queryOne<{ user_id: number }>(
    'SELECT user_id FROM user_identities WHERE provider = ? AND openid = ? LIMIT 1',
    provider, openid
  );
  return identity ? findUserById(identity.user_id) : null;
}

/** 小程序历史账号：openid 列即小程序 openid */
async function findMiniUserByLegacyOpenid(openid: string): Promise<ResolvedUser | null> {
  return queryOne<ResolvedUser>(
    `SELECT ${USER_FIELDS} FROM users WHERE openid = ? LIMIT 1`,
    openid
  );
}

/** PC 历史账号：wx_openid 列存公众号或网页扫码 openid */
async function findPcUserByLegacyOpenid(openid: string): Promise<ResolvedUser | null> {
  return queryOne<ResolvedUser>(
    `SELECT ${USER_FIELDS} FROM users WHERE wx_openid = ? LIMIT 1`,
    openid
  );
}

/** PC 侧按 unionid 归到同一个 PC 账号（不含小程序账号） */
async function findPcUserByUnionid(unionid: string): Promise<ResolvedUser | null> {
  const identity = await queryOne<{ user_id: number }>(
    `SELECT user_id FROM user_identities
     WHERE unionid = ? AND provider IN (${PC_PROVIDERS})
     LIMIT 1`,
    unionid
  );
  if (identity) return findUserById(identity.user_id);

  // 迁移尚未回填时的兜底：users 上有 unionid 但还没有任何身份记录
  const legacy = await queryOne<{ id: number }>(
    `SELECT id FROM users
     WHERE wx_unionid = ?
       AND NOT EXISTS (SELECT 1 FROM user_identities ui WHERE ui.user_id = users.id)
     LIMIT 1`,
    unionid
  );
  return legacy ? findUserById(legacy.id) : null;
}

async function attachIdentity(userId: number, input: WxLoginInput): Promise<void> {
  const existing = await queryOne<{ user_id: number }>(
    'SELECT user_id FROM user_identities WHERE provider = ? AND openid = ? LIMIT 1',
    input.provider, input.openid
  );

  if (existing) {
    if (existing.user_id !== userId) {
      throw new IdentityConflictError('identity_owned', '该微信已绑定其他账号');
    }
    if (input.unionid) {
      await execute(
        `UPDATE user_identities
         SET unionid = COALESCE(NULLIF(unionid, ''), ?),
             nickname = COALESCE(nickname, ?),
             avatar = COALESCE(avatar, ?),
             updated_at = datetime('now')
         WHERE provider = ? AND openid = ?`,
        input.unionid, input.nickname || null, input.avatar || null, input.provider, input.openid
      );
    }
    return;
  }

  // 历史回填的 wechat_legacy 行：本次登录确认了具体来源，把 provider 纠正过来
  const legacy = await queryOne<{ id: number; user_id: number }>(
    `SELECT id, user_id FROM user_identities WHERE provider = 'wechat_legacy' AND openid = ? LIMIT 1`,
    input.openid
  );
  if (legacy) {
    if (legacy.user_id !== userId) {
      throw new IdentityConflictError('identity_owned', '该微信已绑定其他账号');
    }
    await execute(
      `UPDATE user_identities
       SET provider = ?,
           unionid = COALESCE(NULLIF(unionid, ''), ?),
           nickname = COALESCE(nickname, ?),
           avatar = COALESCE(avatar, ?),
           updated_at = datetime('now')
       WHERE id = ?`,
      input.provider, input.unionid || null, input.nickname || null, input.avatar || null, legacy.id
    );
    return;
  }

  await execute(
    `INSERT INTO user_identities (user_id, provider, openid, unionid, nickname, avatar, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
    userId, input.provider, input.openid, input.unionid || null, input.nickname || null, input.avatar || null
  );
}

/** 同步 users 表上的历史字段，保证旧接口/设置页仍能读到绑定状态 */
async function syncLegacyFields(userId: number, input: WxLoginInput): Promise<void> {
  await execute(
    `UPDATE users SET
       wx_openid = CASE WHEN wx_openid IS NULL OR wx_openid = '' THEN ? ELSE wx_openid END,
       wx_unionid = CASE WHEN wx_unionid IS NULL OR wx_unionid = '' THEN ? ELSE wx_unionid END,
       wx_nickname = COALESCE(wx_nickname, ?),
       wx_avatar = COALESCE(wx_avatar, ?),
       updated_at = datetime('now')
     WHERE id = ?`,
    input.openid,
    input.unionid || null,
    input.nickname || null,
    input.avatar || null,
    userId
  );

  if (input.provider === 'mini') {
    await execute(
      `UPDATE users SET openid = CASE WHEN openid IS NULL OR openid = '' THEN ? ELSE openid END WHERE id = ?`,
      input.openid, userId
    );
  }

  if (input.phone) {
    await execute(
      `UPDATE users SET phone = ?, phone_verified = 1, updated_at = datetime('now')
       WHERE id = ? AND (phone IS NULL OR phone = '')`,
      input.phone, userId
    );
  }
}

async function createUser(input: WxLoginInput): Promise<ResolvedUser> {
  const isMini = input.provider === 'mini';
  const nickname = input.nickname || '微信用户';

  const result = await execute(
    `INSERT INTO users
       (openid, wx_openid, wx_unionid, wx_nickname, wx_avatar, phone, phone_verified, nickname, avatar_url, role, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'user', 'active', datetime('now'), datetime('now'))`,
    isMini ? input.openid : null,
    input.openid,
    input.unionid || null,
    input.nickname || null,
    input.avatar || null,
    input.phone || null,
    input.phone ? 1 : 0,
    nickname,
    input.avatar || null
  );

  const userId = result.meta?.last_row_id || 0;
  const created = await findUserById(userId);
  if (!created) throw new Error('创建用户失败');
  await attachIdentity(userId, input);
  return created;
}

export async function resolveOrCreateUser(input: WxLoginInput): Promise<ResolvedUser> {
  if (!input.unionid) {
    console.warn(`[wx-identity] ${input.provider} 登录未返回 unionid`);
  }

  let user: ResolvedUser | null = null;

  if (input.provider === 'mini') {
    // 小程序：只认自己的 openid，保持账号独立
    user = await findUserByProviderOpenid('mini', input.openid);
    if (!user) user = await findMiniUserByLegacyOpenid(input.openid);
  } else {
    // PC：先精确定位本应用身份，再在 PC 侧按 unionid 归到同一账号
    user = await findUserByProviderOpenid(input.provider, input.openid);
    if (!user) user = await findPcUserByLegacyOpenid(input.openid);
    if (!user && input.unionid) user = await findPcUserByUnionid(input.unionid);
  }

  if (!user) return createUser(input);

  await attachIdentity(user.id, input);
  await syncLegacyFields(user.id, input);

  return (await findUserById(user.id)) || user;
}

/**
 * 把微信身份绑定到当前已登录账号（手机号登录后扫码绑定）
 * - openid 已被其他账号占用 → 冲突
 * - unionid 已属于其他账号 → 冲突
 * - 当前账号已绑定另一个微信 → 冲突
 */
export async function bindIdentityToUser(userId: number, input: WxLoginInput): Promise<void> {
  const identity = await queryOne<{ user_id: number }>(
    'SELECT user_id FROM user_identities WHERE provider = ? AND openid = ? LIMIT 1',
    input.provider, input.openid
  );
  if (identity && identity.user_id !== userId) {
    throw new IdentityConflictError('identity_owned', '该微信已绑定其他账号');
  }

  if (input.unionid) {
    const owner = await queryOne<{ user_id: number }>(
      'SELECT user_id FROM user_identities WHERE unionid = ? AND user_id <> ? LIMIT 1',
      input.unionid, userId
    );
    if (owner) {
      throw new IdentityConflictError('identity_owned', '该微信已关联其他账号，请使用微信登录');
    }

    const other = await queryOne<{ id: number }>(
      `SELECT id FROM user_identities
       WHERE user_id = ? AND unionid IS NOT NULL AND unionid <> '' AND unionid <> ?
       LIMIT 1`,
      userId, input.unionid
    );
    const legacy = await queryOne<{ wx_unionid: string | null }>(
      'SELECT wx_unionid FROM users WHERE id = ?',
      userId
    );
    if (other || (legacy?.wx_unionid && legacy.wx_unionid !== input.unionid)) {
      throw new IdentityConflictError('identity_owned', '当前账号已绑定其他微信，请先解绑');
    }
  }

  await attachIdentity(userId, input);
  await syncLegacyFields(userId, input);
}
