'use client';
import { useState, useEffect } from 'react';

interface Lead {
  id: number;
  asset_id: number;
  asset_title: string;
  user_nickname: string;
  unlock_type: string;
  notes: string | null;
  created_at: string;
  appointment_id: number | null;
  appointment_status: 'pending' | 'confirmed' | 'cancelled' | 'completed' | null;
}

export default function MyLeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  useEffect(() => {
    fetch('/api/dashboard/leads')
      .then((r) => r.json())
      .then((d: any) => { if (d.success) setLeads(d.data || []); })
      .finally(() => setLoading(false));
  }, []);

  // 解析预约带看的 notes 字段
  function parseNotes(notes: string | null): { name?: string; phone?: string; note?: string } {
    if (!notes) return {};
    try {
      const parsed = JSON.parse(notes);
      return {
        name: parsed.name || parsed.contact_name,
        phone: parsed.phone || parsed.contact_phone,
        note: parsed.note || parsed.notes,
      };
    } catch {
      return { note: notes };
    }
  }

  function getAppointmentStatus(status: string) {
    switch (status) {
      case 'confirmed': return { label: '已确认', color: 'bg-green-100 text-green-700' };
      case 'cancelled': return { label: '已取消', color: 'bg-gray-100 text-gray-600' };
      case 'completed': return { label: '已完成', color: 'bg-blue-100 text-blue-700' };
      default: return { label: '待确认', color: 'bg-amber-100 text-amber-700' };
    }
  }

  async function updateAppointment(id: number, action: 'confirm' | 'cancel') {
    if (action === 'cancel' && !window.confirm('确定取消这条预约吗？')) return;
    setUpdatingId(id);
    try {
      const response = await fetch('/api/appointments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action }),
      });
      const result: any = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || '操作失败');
      setLeads(current => current.map(lead => lead.appointment_id === id
        ? { ...lead, appointment_status: result.data.status }
        : lead
      ));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : '操作失败，请稍后重试');
    } finally {
      setUpdatingId(null);
    }
  }

  function getTypeBadge(type: string) {
    switch (type) {
      case 'appointment':
        return { icon: '📅', label: '预约带看', color: 'bg-green-100 text-green-700' };
      case 'phone':
        return { icon: '📱', label: '电话解锁', color: 'bg-blue-100 text-blue-700' };
      default:
        return { icon: '🔗', label: type, color: 'bg-gray-100 text-gray-700' };
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">📋 我的线索</h1>

      <div className="bg-white rounded-xl border border-gray-100 overflow-x-auto">
        <table className="w-full min-w-[1000px] text-sm">
          <thead>
            <tr className="bg-gray-50 text-left">
              <th className="px-4 py-3 font-medium text-gray-500">类型</th>
              <th className="px-4 py-3 font-medium text-gray-500">资产标题</th>
              <th className="px-4 py-3 font-medium text-gray-500">感兴趣用户</th>
              <th className="px-4 py-3 font-medium text-gray-500">联系电话</th>
              <th className="px-4 py-3 font-medium text-gray-500">备注</th>
              <th className="px-4 py-3 font-medium text-gray-500">时间</th>
              <th className="px-4 py-3 font-medium text-gray-500">预约状态</th>
              <th className="px-4 py-3 font-medium text-gray-500">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">加载中...</td></tr>
            ) : leads.length > 0 ? leads.map((lead) => {
              const badge = getTypeBadge(lead.unlock_type);
              const parsed = parseNotes(lead.notes);
              const appointmentStatus = lead.unlock_type === 'appointment' && lead.appointment_id
                ? getAppointmentStatus(lead.appointment_status || 'pending')
                : null;
              return (
                <tr key={lead.id} className="hover:bg-gray-50/50">
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${badge.color}`}>
                      <span>{badge.icon}</span>
                      <span>{badge.label}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <a href={`/asset/${lead.asset_id}`} className="font-medium text-gray-900 hover:text-brand-green hover:underline">
                      {lead.asset_title}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-gray-700">{parsed.name || lead.user_nickname || '匿名'}</td>
                  <td className="px-4 py-3">
                    {parsed.phone ? (
                      <a href={`tel:${parsed.phone}`} className="text-brand-green font-medium hover:underline">
                        {parsed.phone}
                      </a>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs max-w-[200px] truncate">{parsed.note || '-'}</td>
                  <td className="px-4 py-3 text-gray-400 text-xs">{lead.created_at?.substring(0, 16)}</td>
                  <td className="px-4 py-3">
                    {appointmentStatus ? (
                      <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${appointmentStatus.color}`}>
                        {appointmentStatus.label}
                      </span>
                    ) : <span className="text-gray-400">-</span>}
                  </td>
                  <td className="px-4 py-3">
                    {lead.unlock_type === 'appointment' && lead.appointment_id && (lead.appointment_status || 'pending') === 'pending' ? (
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={updatingId === lead.appointment_id}
                          onClick={() => updateAppointment(lead.appointment_id!, 'confirm')}
                          className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-medium hover:bg-green-700 disabled:opacity-50"
                        >
                          {updatingId === lead.appointment_id ? '处理中' : '确认'}
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === lead.appointment_id}
                          onClick={() => updateAppointment(lead.appointment_id!, 'cancel')}
                          className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 disabled:opacity-50"
                        >
                          取消
                        </button>
                      </div>
                    ) : <span className="text-gray-400">-</span>}
                  </td>
                </tr>
              );
            }) : (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">暂无线索</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
