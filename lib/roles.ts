// 角色常量（客户端/服务端通用，不依赖数据库）

export const ROLE_LABELS: Record<string, string> = {
  buyer: '普通用户',
  user: '普通用户',
  broker: '合伙人',
  village_org: '村集体',
  data_editor: '数据录入员',
  project_publisher: '项目发布者',
  notary: '公证处',
  lawyer: '律师',
  fengshui: '风水师',
  admin: '平台运营',
  superadmin: '超级管理员',
};

export const ROLE_LEVELS: Record<string, number> = {
  buyer: 10,
  user: 10,
  broker: 20,
  village_org: 20,
  data_editor: 15,
  project_publisher: 25,
  notary: 20,
  lawyer: 20,
  fengshui: 15,
  admin: 50,
  superadmin: 100,
};

/** 用户可自主申请的业务角色（不含基础用户与管理角色） */
export const APPLICABLE_ROLES = [
  'broker',
  'village_org',
  'data_editor',
  'project_publisher',
  'notary',
  'lawyer',
  'fengshui',
] as const;

/** 跨账号聚合时只共享业务角色，管理角色不随账号组扩散 */
export const BUSINESS_ROLES = new Set<string>([...APPLICABLE_ROLES, 'user']);

export function isBusinessRole(role: string): boolean {
  return BUSINESS_ROLES.has(role);
}

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] || role;
}
