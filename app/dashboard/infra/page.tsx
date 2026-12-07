'use client';
import { useState, useEffect } from 'react';

interface InfraRating {
  id: number;
  region: string;
  province: string | null;
  city: string | null;
  signal_5g_ms: number;
  hospital_min: number;
  grid_redundancy: number;
  overall_grade: string;
  updated_at: string;
}

const emptyForm = {
  region: '', province: '', city: '', signal_5g_ms: '', hospital_min: '', grid_redundancy: '', overall_grade: 'B',
};

export default function DashboardInfraPage() {
  const [rows, setRows] = useState<InfraRating[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState('');

  const load = () => {
    setLoading(true);
    fetch('/api/dashboard/infra')
      .then((r) => r.json())
      .then((d: any) => { if (d.success) setRows(d.data || []); else setMessage(d.error || '加载失败'); })
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const save = async () => {
    const payload = editing === null
      ? { action: 'add', ...form }
      : { action: 'update', id: editing, ...form };
    const res = await fetch('/api/dashboard/infra', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json() as any;
    if (data.success) {
      setEditing(null);
      setForm(emptyForm);
      setMessage('保存成功');
      load();
    } else {
      setMessage(data.error || '保存失败');
    }
  };

  const editRow = (row: InfraRating) => {
    setEditing(row.id);
    setForm({
      region: row.region,
      province: row.province || '',
      city: row.city || '',
      signal_5g_ms: String(row.signal_5g_ms || ''),
      hospital_min: String(row.hospital_min || ''),
      grid_redundancy: String(row.grid_redundancy || ''),
      overall_grade: row.overall_grade || 'B',
    });
  };

  if (loading) return <div className="text-center py-16 text-gray-400">加载中...</div>;

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">📡 基建数据</h1>
      {message && <div className="mb-4 px-4 py-3 rounded-lg text-sm bg-blue-50 text-blue-700 border border-blue-200">{message}</div>}

      <div className="bg-white rounded-xl border border-gray-100 p-5 mb-6">
        <h2 className="font-bold text-gray-900 mb-4">{editing === null ? '新增基建数据' : '编辑基建数据'}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input placeholder="地区/区域名称" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
          <input placeholder="省份" value={form.province} onChange={(e) => setForm({ ...form, province: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
          <input placeholder="城市" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
          <input placeholder="5G 延迟(ms)" value={form.signal_5g_ms} onChange={(e) => setForm({ ...form, signal_5g_ms: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
          <input placeholder="到三甲医院(分钟)" value={form.hospital_min} onChange={(e) => setForm({ ...form, hospital_min: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
          <input placeholder="电网冗余(1/2)" value={form.grid_redundancy} onChange={(e) => setForm({ ...form, grid_redundancy: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
          <select value={form.overall_grade} onChange={(e) => setForm({ ...form, overall_grade: e.target.value })} className="border rounded-lg px-3 py-2 text-sm">
            {['A', 'B', 'C', 'D'].map((g) => <option key={g} value={g}>{g} 级</option>)}
          </select>
        </div>
        <div className="mt-4 flex gap-2">
          <button onClick={save} className="px-4 py-2 rounded-lg bg-brand-green text-white text-sm">保存</button>
          {editing !== null && <button onClick={() => { setEditing(null); setForm(emptyForm); }} className="px-4 py-2 rounded-lg border border-gray-200 text-sm">取消编辑</button>}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500">
            <tr>
              <th className="text-left px-4 py-3">地区</th>
              <th className="text-left px-4 py-3">省市</th>
              <th className="text-left px-4 py-3">5G</th>
              <th className="text-left px-4 py-3">医院</th>
              <th className="text-left px-4 py-3">电网</th>
              <th className="text-left px-4 py-3">等级</th>
              <th className="text-left px-4 py-3">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-gray-100">
                <td className="px-4 py-3">{row.region}</td>
                <td className="px-4 py-3 text-gray-500">{[row.province, row.city].filter(Boolean).join(' / ') || '-'}</td>
                <td className="px-4 py-3">{row.signal_5g_ms}ms</td>
                <td className="px-4 py-3">{row.hospital_min}分钟</td>
                <td className="px-4 py-3">{row.grid_redundancy}</td>
                <td className="px-4 py-3">{row.overall_grade}</td>
                <td className="px-4 py-3"><button onClick={() => editRow(row)} className="text-brand-green hover:underline">编辑</button></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">暂无基建数据</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
