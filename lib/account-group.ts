import { query, queryOne } from './db';
import { isBusinessRole, ROLE_LABELS, ROLE_LEVELS } from './roles';

/**
 * 账号组（Account Group）
 *
 * 同一微信 unionid 下的多个账号自动组成一个组：
 * - 不合并账号、不迁移资产/线索/订单
 * - 读取时把组内「业务角色」的能力做并集
 * - admin / superadmin 不随账号组扩散
 */

export const PROVIDER_LABELS: Record<string, string> = {
  mini: '小程序',
  gzh: '公众号',
  open: '网页扫码',
  wechat_legacy: '微信',
};

/** 历史基础角色 buyer 统一按 user 处理 */
const normalizeRole = (role: string) => (role === 'buyer' ? 'user' : role);

export interface LinkedAccount {
  id: number;
  nickname: string;
  avatar_url: string | null;
  phone_masked: string | null;
  primary_role: string;
  primary_role_label: string;
  roles: string[];
  role_labels: string[];
  providers: string[];
  provider_labels: string[];
  is_current: boolean;
}

export interface RoleCapability {
  role: string;
  label: string;
  source: 'current' | 'linked';
  account_id: number;
}

export interface AccountGroupInfo {
  unionid: string | null;
  linked_accounts: LinkedAccount[];
  effective_roles: string[];
  capabilities: RoleCapability[];
  has_multiple_accounts: boolean;
}

interface MemberRow {
  id: number;
  nickname: string | null;
  role: string;
  avatar_url: string | null;
  phone: string | null;
  wx_openid: string | null;
  wx_unionid: string | null;
  status: string;
  created_at: string | null;
}

const EMPTY_GROUP: AccountGroupInfo = {
  unionid: null,
  linked_accounts: [],
  effective_roles: [],
  capabilities: [],
  has_multiple_accounts: false,
};

function unique(list: string[]): string[] {
  return Array.from(new Set(list.filter(Boolean)));
}

function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  if (phone.length < 7) return phone;
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

function placeholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(',');
}

async function getMemberIds(userId: number, unionid: string | null): Promise<number[]> {
  const ids = new Set<number>([userId]);
  if (!unionid) return [...ids];

  const byIdentity = await query<{ user_id: number }>(
    'SELECT DISTINCT user_id FROM user_identities WHERE unionid = ? LIMIT 20',
    unionid
  );
  byIdentity.forEach((row) => ids.add(row.user_id));

  // 兼容尚未回填 user_identities 的历史账号
  const byUser = await query<{ id: number }>(
    'SELECT id FROM users WHERE wx_unionid = ? LIMIT 20',
    unionid
  );
  byUser.forEach((row) => ids.add(row.id));

  return [...ids].slice(0, 20);
}

export async function getAccountGroup(userId: number): Promise<AccountGroupInfo> {
  const current = await queryOne<MemberRow>(
    'SELECT id, nickname, role, avatar_url, phone, wx_openid, wx_unionid, status, created_at FROM users WHERE id = ?',
    userId
  );
  if (!current) return { ...EMPTY_GROUP };

  let unionid = current.wx_unionid || null;
  if (!unionid) {
    const identity = await queryOne<{ unionid: string }>(
      `SELECT unionid FROM user_identities
       WHERE user_id = ? AND unionid IS NOT NULL AND unionid <> '' LIMIT 1`,
      userId
    );
    unionid = identity?.unionid || null;
  }

  const ids = await getMemberIds(userId, unionid);
  const ph = placeholders(ids.length);

  const members = await query<MemberRow>(
    `SELECT id, nickname, role, avatar_url, phone, wx_openid, wx_unionid, status, created_at
     FROM users WHERE id IN (${ph})`,
    ...ids
  );
  // 封禁账号不参与能力聚合，但当前账号要保留展示
  const activeMembers = members.filter((m) => m.status === 'active' || m.id === userId);

  const approvedRows = await query<{ user_id: number; role: string }>(
    `SELECT user_id, role FROM user_roles WHERE status = 'approved' AND user_id IN (${ph})`,
    ...ids
  );
  const identityRows = await query<{ user_id: number; provider: string }>(
    `SELECT user_id, provider FROM user_identities WHERE user_id IN (${ph})`,
    ...ids
  );

  const approvedMap = new Map<number, string[]>();
  approvedRows.forEach((row) => {
    const list = approvedMap.get(row.user_id) || [];
    list.push(row.role);
    approvedMap.set(row.user_id, list);
  });

  const providersMap = new Map<number, string[]>();
  identityRows.forEach((row) => {
    const list = providersMap.get(row.user_id) || [];
    list.push(row.provider);
    providersMap.set(row.user_id, list);
  });

  activeMembers.sort((a, b) => {
    if (a.id === userId) return -1;
    if (b.id === userId) return 1;
    return (a.created_at || '').localeCompare(b.created_at || '');
  });

  const linked_accounts: LinkedAccount[] = activeMembers.map((m) => {
    const roles = unique([normalizeRole(m.role), ...(approvedMap.get(m.id) || []).map(normalizeRole)]);
    const providers = unique(providersMap.get(m.id) || []);
    return {
      id: m.id,
      nickname: m.nickname || `账号#${m.id}`,
      avatar_url: m.avatar_url,
      phone_masked: maskPhone(m.phone),
      primary_role: normalizeRole(m.role),
      primary_role_label: ROLE_LABELS[normalizeRole(m.role)] || normalizeRole(m.role),
      roles,
      // 有业务角色时不展示基础角色，避免「普通用户 / 合伙人」同时出现
      role_labels: (roles.length > 1 ? roles.filter((r) => r !== 'user') : roles)
        .map((r) => ROLE_LABELS[r] || r),
      providers,
      provider_labels: providers.map((p) => PROVIDER_LABELS[p] || p),
      is_current: m.id === userId,
    };
  });

  // 有效角色 = 当前账号全部角色 + 关联账号的业务角色
  const currentAccount = linked_accounts.find((m) => m.is_current);
  const effective_roles: string[] = [...(currentAccount?.roles || [normalizeRole(current.role)])];
  for (const account of linked_accounts) {
    if (account.is_current) continue;
    for (const role of account.roles) {
      if (!isBusinessRole(role)) continue;
      if (!effective_roles.includes(role)) effective_roles.push(role);
    }
  }

  // 能力只展示业务角色；纯基础用户时才展示「普通用户」
  const extraRoles = effective_roles.filter((r) => r !== 'user');
  const displayRoles = extraRoles.length > 0 ? extraRoles : effective_roles;
  const capabilities: RoleCapability[] = displayRoles
    .map((role): RoleCapability => {
      const owner = linked_accounts.find((m) => m.roles.includes(role));
      return {
        role,
        label: ROLE_LABELS[role] || role,
        source: owner?.is_current ? 'current' : 'linked',
        account_id: owner?.id || userId,
      };
    })
    .sort((a, b) => (ROLE_LEVELS[b.role] || 0) - (ROLE_LEVELS[a.role] || 0));

  return {
    unionid,
    linked_accounts,
    effective_roles,
    capabilities,
    has_multiple_accounts: linked_accounts.length > 1,
  };
}

/** 读取时合并后的有效角色（权限计算用） */
export async function getEffectiveRoles(userId: number): Promise<string[]> {
  const group = await getAccountGroup(userId);
  return group.effective_roles;
}

/** 账号中心接口用：查询异常时降级为空组，避免影响基础资料展示 */
export async function getAccountGroupSafe(userId: number): Promise<AccountGroupInfo> {
  try {
    return await getAccountGroup(userId);
  } catch (error) {
    console.error('[account-group] 查询失败（请确认已执行 user_roles 迁移）:', error);
    return { ...EMPTY_GROUP };
  }
}
