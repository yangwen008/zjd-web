'use client';

import { useState, useEffect } from 'react';
import UserEditForm, { UserInfo } from '@/components/shared/UserEditForm';

interface RoleApplication {
  id: number;
  role: string;
  role_label: string;
  status: string;
  apply_reason: string | null;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface AvailableRole {
  role: string;
  label: string;
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  pending: { label: '待审核', cls: 'bg-yellow-100 text-yellow-700' },
  approved: { label: '已通过', cls: 'bg-green-100 text-green-700' },
  rejected: { label: '已拒绝', cls: 'bg-red-100 text-red-600' },
};

export default function ProfilePage() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const [applications, setApplications] = useState<RoleApplication[]>([]);
  const [availableRoles, setAvailableRoles] = useState<AvailableRole[]>([]);
  const [showApply, setShowApply] = useState(false);
  const [applyRole, setApplyRole] = useState('');
  const [applyReason, setApplyReason] = useState('');
  const [applying, setApplying] = useState(false);

  const loadRoleData = async () => {
    try {
      const res = await fetch('/api/auth/role-apply');
      const d = await res.json() as any;
      if (d.success) {
        const roles: AvailableRole[] = d.available_roles || [];
        setApplications(d.applications || []);
        setAvailableRoles(roles);
        setApplyRole((prev) => (roles.some((r) => r.role === prev) ? prev : (roles[0]?.role || '')));
      }
    } catch {}
  };

  useEffect(() => {
    fetch('/api/dashboard/profile')
      .then((r) => r.json())
      .then((d: any) => {
        if (d.success) setUser(d.data);
      })
      .finally(() => setLoading(false));

    loadRoleData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const show = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 3000); };

  const handleSave = async (data: Record<string, any>) => {
    const res = await fetch('/api/dashboard/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const d = await res.json() as any;
    if (d.success) show('✅ 已保存');
    else show(`❌ ${d.error}`);
  };

  const submitRoleApply = async () => {
    if (!applyRole || applying) return;
    setApplying(true);
    try {
      const res = await fetch('/api/auth/role-apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: applyRole, reason: applyReason }),
      });
      const d = await res.json() as any;
      if (d.success) {
        show(`✅ ${d.message}`);
        setApplyReason('');
        setShowApply(false);
        await loadRoleData();
      } else {
        show(`❌ ${d.error}`);
      }
    } catch {
      show('❌ 提交失败，请稍后重试');
    } finally {
      setApplying(false);
    }
  };

  if (loading) return <div className="text-center py-16 text-gray-400">加载中...</div>;
  if (!user) return null;

  const linkedAccounts = user.linked_accounts || [];
  const capabilities = user.capabilities || [];

  return (
    <div className="max-w-6xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">👤 个人资料</h1>
        <p className="text-sm text-gray-500 mt-1">管理您的资料、角色能力与账号关联</p>
      </div>

      {msg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
          <div className={`${msg.startsWith('✅') ? 'bg-green-600 text-white' : 'bg-red-600 text-white'} px-8 py-4 rounded-xl shadow-2xl text-sm font-medium`}>
            {msg}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2">
          <UserEditForm
            user={user}
            mode="self"
            onSave={handleSave}
            onCancel={() => {}}
            showMsg={show}
          />
        </div>

        <div className="space-y-6">
          {/* 账号与能力 */}
      <div className="bg-white rounded-xl border border-gray-100 p-5">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-bold text-gray-900">🧩 账号与能力</h2>
          {linkedAccounts.length > 1 && (
            <span className="text-xs bg-brand-green/10 text-brand-green px-2 py-0.5 rounded-full">
              已关联 {linkedAccounts.length} 个账号
            </span>
          )}
        </div>
        <p className="text-xs text-gray-500 mb-4">
          同一微信下的多个账号会自动关联，能力合并使用；资产、线索和订单仍归属各自的账号。
        </p>

        {capabilities.length > 0 ? (
          <div className="flex flex-wrap gap-2 mb-5">
            {capabilities.map((c) => (
              <span key={c.role} className="inline-flex items-center gap-1.5 text-xs bg-gray-50 border border-gray-200 text-gray-700 px-2.5 py-1 rounded-full">
                <span className="font-medium">{c.label}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${c.source === 'current' ? 'bg-brand-green/10 text-brand-green' : 'bg-blue-50 text-blue-600'}`}>
                  {c.source === 'current' ? '当前账号' : '关联账号'}
                </span>
              </span>
            ))}
          </div>
        ) : (
          <div className="text-sm text-gray-400 mb-4">暂未获取到角色能力</div>
        )}

        <div className="space-y-2">
          {linkedAccounts.map((account) => (
            <div
              key={account.id}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border ${account.is_current ? 'border-brand-green/40 bg-brand-green/5' : 'border-gray-100 bg-gray-50/60'}`}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-900 truncate">{account.nickname}</span>
                  {account.is_current && (
                    <span className="text-[10px] bg-brand-green text-white px-1.5 py-0.5 rounded-full">当前</span>
                  )}
                </div>
                <div className="text-xs text-gray-500 mt-0.5">
                  {account.provider_labels?.length ? account.provider_labels.join(' / ') : '未绑定微信'}
                  {account.phone_masked ? ` · ${account.phone_masked}` : ''}
                </div>
              </div>
              <div className="flex flex-wrap gap-1 justify-end">
                {account.role_labels?.map((label) => (
                  <span key={label} className="text-[11px] bg-white border border-gray-200 text-gray-600 px-1.5 py-0.5 rounded">
                    {label}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 角色申请 */}
      <div className="bg-white rounded-xl border border-gray-100 p-5">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-bold text-gray-900">🎯 角色申请</h2>
          <button
            onClick={() => setShowApply((v) => !v)}
            className="text-xs text-brand-green hover:underline"
          >
            {showApply ? '收起' : '＋ 申请新角色'}
          </button>
        </div>
        <p className="text-xs text-gray-500 mb-4">
          审核通过后角色能力会叠加到当前账号，立即生效，不会改变现有资料与数据归属。
        </p>

        {showApply && (
          availableRoles.length === 0 ? (
            <div className="text-sm text-gray-400">暂无可申请的角色</div>
          ) : (
            <div className="space-y-3">
              <select
                value={applyRole}
                onChange={(e) => setApplyRole(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-brand-green"
              >
                {availableRoles.map((r) => (
                  <option key={r.role} value={r.role}>{r.label}</option>
                ))}
              </select>
              <textarea
                value={applyReason}
                onChange={(e) => setApplyReason(e.target.value)}
                placeholder="请简要说明申请理由，便于管理员审核（选填）"
                maxLength={300}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-brand-green min-h-[90px]"
              />
              <button
                onClick={submitRoleApply}
                disabled={applying}
                className={`px-5 py-2 text-sm rounded-lg text-white ${applying ? 'bg-gray-300' : 'bg-brand-green hover:opacity-90'}`}
              >
                {applying ? '提交中...' : '提交申请'}
              </button>
            </div>
          )
        )}

        {applications.length > 0 && (
          <div className="mt-5 pt-4 border-t border-gray-100 space-y-2">
            {applications.map((a) => {
              const meta = STATUS_META[a.status] || { label: a.status, cls: 'bg-gray-100 text-gray-600' };
              return (
                <div key={a.id} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-800">{a.role_label}</span>
                      <span className={`text-[11px] px-1.5 py-0.5 rounded-full ${meta.cls}`}>{meta.label}</span>
                    </div>
                    {a.apply_reason && <div className="text-xs text-gray-500 mt-0.5 truncate">理由：{a.apply_reason}</div>}
                    {a.review_note && <div className="text-xs text-gray-500 mt-0.5">审核说明：{a.review_note}</div>}
                  </div>
                  <span className="text-xs text-gray-400 shrink-0">{a.created_at?.substring(0, 10)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Permissions */}
      <div className="bg-white rounded-xl border border-gray-100 p-5">
        <h2 className="font-bold text-gray-900 mb-4">🔑 我的权限</h2>
        <div className="flex flex-wrap gap-2">
          {(user.permissions || []).map((p) => (
            <span key={p} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">{p}</span>
          ))}
        </div>
      </div>
        </div>
      </div>
    </div>
  );
}
