'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

interface UserInfo {
  id: number; nickname: string; role: string; role_label: string; permissions: string[];
  roles?: string[];
  capabilities?: { role: string; label: string; source: 'current' | 'linked' }[];
}

const ROLE_INFO: Record<string, { label: string; desc: string }> = {
  buyer: { label: '普通用户', desc: '发布闲置资产、收藏感兴趣的资产' },
  user: { label: '普通用户', desc: '发布闲置资产、收藏感兴趣的资产' },
  broker: { label: '合伙人', desc: '发布房源、查看客户线索、展示专业领域' },
  village_org: { label: '村集体', desc: '发布村委直发资产、上传授权书、查看线索' },
  project_publisher: { label: '项目发布者', desc: '发布大宗路演项目、管理项目进度' },
  data_editor: { label: '数据录入员', desc: '录入和维护基建数据' },
  notary: { label: '公证处', desc: '在交易服务中心展示公证服务' },
  lawyer: { label: '律师', desc: '在交易服务中心展示法律服务' },
  fengshui: { label: '风水师', desc: '在交易服务中心展示风水勘察服务' },
  admin: { label: '平台运营', desc: '管理平台内容与用户' },
  superadmin: { label: '超级管理员', desc: '平台全部管理权限' },
};

interface Stats {
  totalAssets: number; approvedAssets: number; pendingAssets: number; totalViews: number;
  totalLeads: number; totalFavorites: number; totalBulk: number; totalInfra: number;
}

export default function DashboardPage() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('/api/auth/me').then((r) => r.json()),
      fetch('/api/dashboard/stats').then((r) => r.json()).catch(() => ({ data: null })),
    ]).then(([auth, statData]: any[]) => {
      if (auth.success) setUser(auth.user);
      if (statData?.data) setStats(statData.data);
    }).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-center py-16 text-gray-400">加载中...</div>;
  if (!user) return null;

  const s = stats || { totalAssets: 0, approvedAssets: 0, pendingAssets: 0, totalViews: 0, totalLeads: 0, totalFavorites: 0, totalBulk: 0, totalInfra: 0 };

  // 有效角色 = 当前账号角色 + 已审批角色 + 关联账号业务角色
  const effectiveRoles = user.roles && user.roles.length > 0 ? user.roles : [user.role];
  const hasAnyRole = (roles: string[]) => roles.some((r) => effectiveRoles.includes(r));

  // 根据角色显示不同统计卡片（增加 href 跳转）
  const getCards = () => {
    const cards = [
      { label: '我的发布', value: s.totalAssets, icon: '🏠', color: 'text-blue-600', bg: 'bg-blue-50', href: '/dashboard/assets' },
      { label: '已上架', value: s.approvedAssets, icon: '✅', color: 'text-green-600', bg: 'bg-green-50', href: '/dashboard/assets?status=approved' },
      { label: '审核中', value: s.pendingAssets, icon: '', color: 'text-orange-600', bg: 'bg-orange-50', href: '/dashboard/assets?status=pending' },
      { label: '总浏览量', value: s.totalViews, icon: '👀', color: 'text-purple-600', bg: 'bg-purple-50', href: '#' },
    ];
    if (hasAnyRole(['broker', 'village_org', 'admin', 'superadmin'])) {
      cards.push({ label: '线索数', value: s.totalLeads, icon: '📋', color: 'text-cyan-600', bg: 'bg-cyan-50', href: '/dashboard/leads' });
    }
    if (hasAnyRole(['user', 'broker', 'village_org', 'admin', 'superadmin'])) {
      cards.push({ label: '收藏数', value: s.totalFavorites, icon: '❤️', color: 'text-rose-600', bg: 'bg-rose-50', href: '/dashboard/favorites' });
    }
    if (hasAnyRole(['project_publisher', 'admin', 'superadmin'])) {
      cards.push({ label: '大宗项目', value: s.totalBulk, icon: '🏢', color: 'text-yellow-600', bg: 'bg-yellow-50', href: '/dashboard/bulk-projects' });
    }
    if (hasAnyRole(['data_editor', 'admin', 'superadmin'])) {
      cards.push({ label: '基建数据', value: s.totalInfra, icon: '📡', color: 'text-indigo-600', bg: 'bg-indigo-50', href: '/dashboard/infra' });
    }
    return cards;
  };

  const cards = getCards();

  // 快捷操作
  const quickActions = [
    { label: '发布新资产', desc: '发布您的闲置资产', href: '/dashboard/assets/new', icon: '➕', roles: ['user', 'broker', 'village_org', 'project_publisher', 'admin', 'superadmin'] },
    { label: '查看我的资产', desc: '管理已发布的资产', href: '/dashboard/assets', icon: '🏠', roles: ['user', 'broker', 'village_org', 'project_publisher', 'admin', 'superadmin'] },
    { label: '发布大宗项目', desc: '发布大型路演项目', href: '/dashboard/bulk-projects', icon: '🏢', roles: ['project_publisher', 'admin', 'superadmin'] },
    { label: '查看线索', desc: '跟进客户意向', href: '/dashboard/leads', icon: '📋', roles: ['broker', 'village_org', 'project_publisher', 'admin', 'superadmin'] },
    { label: '我的服务订单', desc: '查看预约、接单和评价', href: '/dashboard/service-orders', icon: '🛡️', roles: ['user', 'notary', 'lawyer', 'fengshui', 'admin', 'superadmin'] },
    { label: '修改个人资料', desc: '更新个人信息', href: '/dashboard/profile', icon: '👤', roles: ['user', 'broker', 'village_org', 'data_editor', 'project_publisher', 'notary', 'lawyer', 'fengshui', 'admin', 'superadmin'] },
  ].filter((a) => a.roles.some((r) => effectiveRoles.includes(r)));

  // 时间段问候
  const hour = new Date().getHours();
  const greeting = hour < 12 ? '🌞 早上好' : hour < 18 ? '️ 下午好' : '🌙 晚上好';

  // 身份描述：合并展示所有有效角色
  const roleText = user.capabilities?.map((c) => c.label).join(' · ') || user.role_label;
  const roleDesc = effectiveRoles
    .map((r) => ROLE_INFO[r]?.desc)
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="max-w-5xl">
      {/* Welcome */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">{greeting}，{user.nickname}</h1>
        <p className="text-gray-500 mt-1">
          身份：{roleText}{roleDesc ? ` · ${roleDesc}` : ''}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className={`block ${c.bg} rounded-xl p-5 border border-gray-200/60 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer`}>
            <div className="w-12 h-12 rounded-lg bg-white/60 flex items-center justify-center text-2xl mb-2">{c.icon}</div>
            <div className="text-xs text-gray-500">{c.label}</div>
            <div className={`text-2xl font-bold ${c.color} font-mono`}>{c.value.toLocaleString()}</div>
          </Link>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-xl border border-gray-100 p-6 mb-8 shadow-sm">
        <h2 className="font-bold text-gray-900 mb-4">⚡ 快捷操作</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {quickActions.map((a) => (
            <Link key={a.href} href={a.href} className="flex items-center space-x-3 p-4 rounded-xl border border-gray-100 hover:border-brand-green/30 hover:bg-brand-green/5 hover:shadow-sm transition-all">
              <div className="w-10 h-10 rounded-lg bg-gray-50 flex items-center justify-center text-xl">{a.icon}</div>
              <div>
                <div className="text-sm font-medium text-gray-900">{a.label}</div>
                <div className="text-xs text-gray-500">{a.desc}</div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* 角色能力 */}
      <div className="bg-white rounded-xl border border-gray-100 p-6 shadow-sm">
        <h2 className="font-bold text-gray-900 mb-4">🧩 我的角色能力</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {effectiveRoles.map((role) => {
            const info = ROLE_INFO[role];
            if (!info) return null;
            return (
              <div key={role} className="flex items-start gap-3 rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                <span className="text-xl">✨</span>
                <div>
                  <div className="text-sm font-semibold text-gray-900">{info.label}</div>
                  <div className="text-xs text-gray-500 mt-1">{info.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
        {effectiveRoles.length === 1 && effectiveRoles[0] === 'user' && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <p className="text-sm text-gray-500 mb-2">您目前是普通用户，可以申请成为合伙人解锁更多能力。</p>
            <Link href="/register" className="inline-block bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
              申请成为合伙人
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
