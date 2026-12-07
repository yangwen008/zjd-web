'use client';
import { useState, useEffect } from 'react';

interface ServiceOrder {
  id: number;
  professional_id: number;
  professional_name: string;
  prof_type: string;
  service_name: string;
  status: string;
  status_label: string;
  viewer_role: 'customer' | 'provider';
  contact_name: string | null;
  contact_phone: string | null;
  notes: string | null;
  review_rating: number | null;
  review_text: string | null;
  created_at: string;
}

const TYPE_LABELS: Record<string, string> = {
  notary: '公证处',
  lawyer: '律师',
  fengshui: '风水师',
};

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  accepted: 'bg-blue-50 text-blue-700 border-blue-200',
  completed: 'bg-green-50 text-green-700 border-green-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  cancelled: 'bg-gray-50 text-gray-600 border-gray-200',
};

export default function ServiceOrdersPage() {
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [message, setMessage] = useState('');

  const loadOrders = () => {
    setLoading(true);
    fetch('/api/dashboard/professional-orders')
      .then((r) => r.json())
      .then((d: any) => {
        if (d.success) setOrders(d.data || []);
        else setMessage(d.error || '加载失败');
      })
      .finally(() => setLoading(false));
  };

  useEffect(loadOrders, []);

  const updateStatus = async (id: number, status: string) => {
    const res = await fetch('/api/dashboard/professional-orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    const data = await res.json() as any;
    if (data.success) {
      setMessage('订单状态已更新');
      loadOrders();
    } else {
      setMessage(data.error || '更新失败');
    }
  };

  const submitReview = async (id: number) => {
    const res = await fetch('/api/dashboard/professional-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, rating, text: reviewText }),
    });
    const data = await res.json() as any;
    if (data.success) {
      setReviewing(null);
      setRating(5);
      setReviewText('');
      setMessage('评价已提交');
      loadOrders();
    } else {
      setMessage(data.error || '评价失败');
    }
  };

  if (loading) return <div className="text-center py-16 text-gray-400">加载中...</div>;

  return (
    <div className="max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">📋 我的服务订单</h1>
      </div>
      {message && (
        <div className="mb-4 px-4 py-3 rounded-lg text-sm bg-blue-50 text-blue-700 border border-blue-200">{message}</div>
      )}

      {orders.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 text-center text-gray-400">
          <div className="text-5xl mb-4">📋</div>
          <p className="text-lg">暂无服务订单</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="bg-white rounded-xl border border-gray-100 p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-gray-900">{order.professional_name}</span>
                    <span className="text-xs text-gray-400">{TYPE_LABELS[order.prof_type] || order.prof_type}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${STATUS_STYLES[order.status] || STATUS_STYLES.cancelled}`}>
                      {order.status_label}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${order.viewer_role === 'provider' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-gray-50 text-gray-600 border-gray-200'}`}>
                      {order.viewer_role === 'provider' ? '我收到的订单' : '我预约的订单'}
                    </span>
                  </div>
                  <div className="text-sm text-gray-600 mt-2">服务：{order.service_name}</div>
                  {order.viewer_role === 'provider' && (
                    <div className="text-xs text-gray-500 mt-1">
                      客户：{order.contact_name || '未填写'} {order.contact_phone ? `· ${order.contact_phone}` : ''}
                      {order.notes ? ` · ${order.notes}` : ''}
                    </div>
                  )}
                  {order.review_rating !== null && (
                    <div className="text-xs text-gray-500 mt-2">
                      评价：{'⭐'.repeat(order.review_rating)} {order.review_text || ''}
                    </div>
                  )}
                  <div className="text-xs text-gray-400 mt-2">{order.created_at}</div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {order.viewer_role === 'provider' && order.status === 'pending' && (
                  <>
                    <button onClick={() => updateStatus(order.id, 'accepted')} className="px-3 py-1.5 rounded-lg bg-brand-green text-white text-sm hover:opacity-90">接单</button>
                    <button onClick={() => updateStatus(order.id, 'rejected')} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm hover:bg-gray-50">拒绝</button>
                  </>
                )}
                {order.viewer_role === 'provider' && order.status === 'accepted' && (
                  <>
                    <button onClick={() => updateStatus(order.id, 'completed')} className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-sm hover:opacity-90">标记完成</button>
                    <button onClick={() => updateStatus(order.id, 'cancelled')} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm hover:bg-gray-50">取消</button>
                  </>
                )}
                {order.viewer_role === 'customer' && order.status === 'completed' && order.review_rating === null && reviewing !== order.id && (
                  <button onClick={() => { setReviewing(order.id); setRating(5); setReviewText(''); }} className="px-3 py-1.5 rounded-lg bg-brand-green text-white text-sm hover:opacity-90">去评价</button>
                )}
              </div>

              {reviewing === order.id && (
                <div className="mt-4 border-t border-gray-100 pt-4 space-y-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">评分</label>
                    <select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="border rounded-lg px-3 py-1.5 text-sm">
                      {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'⭐'.repeat(n)}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">评价内容</label>
                    <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)} rows={3} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="请填写服务评价" />
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => submitReview(order.id)} className="px-4 py-2 rounded-lg bg-brand-green text-white text-sm">提交评价</button>
                    <button onClick={() => setReviewing(null)} className="px-4 py-2 rounded-lg border border-gray-200 text-sm">取消</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
