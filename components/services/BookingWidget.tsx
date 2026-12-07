'use client';

import { useState, useEffect } from 'react';

interface ServiceItem {
  name: string;
  price: string;
  duration: string;
}

// 底部「预约咨询」按钮 + 预约弹窗（客户端交互）
// 数据由服务端父组件传入，提交仍走 /api/professionals/order，行为与原客户端页完全一致
export default function BookingWidget({
  professionalId,
  professionalName,
  services,
}: {
  professionalId: number;
  professionalName: string;
  services: ServiceItem[];
}) {
  const [showBooking, setShowBooking] = useState(false);
  const [selectedService, setSelectedService] = useState('');
  const [bookingForm, setBookingForm] = useState({ contact_name: '', contact_phone: '', notes: '' });
  const [bookingStatus, setBookingStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [bookingMsg, setBookingMsg] = useState('');

  // 监听 Services 列表里「立即预约」按钮的自定义事件
  useEffect(() => {
    const handler = (e: Event) => {
      const name = (e as CustomEvent).detail as string;
      setSelectedService(name);
      setShowBooking(true);
    };
    window.addEventListener('open-booking', handler);
    return () => window.removeEventListener('open-booking', handler);
  }, []);

  const handleBook = async () => {
    if (!selectedService) { setBookingMsg('请选择服务项目'); return; }
    setBookingStatus('loading');
    try {
      const res = await fetch('/api/professionals/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          professional_id: professionalId,
          service_name: selectedService,
          ...bookingForm,
        }),
      });
      const d: any = await res.json();
      if (d.success) {
        setBookingStatus('success');
        setBookingMsg('预约成功！服务商将尽快联系您。');
        setTimeout(() => { setShowBooking(false); setBookingStatus('idle'); }, 2000);
      } else {
        setBookingStatus('error');
        setBookingMsg(d.error || '预约失败');
      }
    } catch {
      setBookingStatus('error');
      setBookingMsg('网络错误');
    }
  };

  return (
    <>
      {/* 底部预约按钮 */}
      <div className="sticky bottom-4 z-10">
        <button
          onClick={() => setShowBooking(true)}
          className="w-full bg-brand-green hover:bg-brand-light text-white py-4 rounded-xl font-bold text-lg shadow-lg transition-colors"
        >
          📞 预约咨询
        </button>
      </div>

      {/* 预约弹窗 */}
      {showBooking && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end justify-center" onClick={() => setShowBooking(false)}>
          <div className="bg-white rounded-t-2xl w-full max-w-lg p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg">预约 {professionalName}</h3>
              <button onClick={() => setShowBooking(false)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>

            {/* 服务选择 */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">选择服务项目</label>
              <select
                value={selectedService}
                onChange={e => setSelectedService(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg"
              >
                <option value="">请选择...</option>
                {services.map((s, i) => (
                  <option key={i} value={s.name}>{s.name} — {s.price}</option>
                ))}
              </select>
            </div>

            {/* 联系信息 */}
            <div className="space-y-3 mb-4">
              <input
                type="text"
                placeholder="您的姓名"
                value={bookingForm.contact_name}
                onChange={e => setBookingForm(f => ({ ...f, contact_name: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg"
              />
              <input
                type="tel"
                placeholder="您的手机号"
                value={bookingForm.contact_phone}
                onChange={e => setBookingForm(f => ({ ...f, contact_phone: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg"
              />
              <textarea
                placeholder="补充说明（选填）"
                value={bookingForm.notes}
                onChange={e => setBookingForm(f => ({ ...f, notes: e.target.value }))}
                rows={2}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg"
              />
            </div>

            {/* 状态提示 */}
            {bookingMsg && (
              <div className={`mb-4 px-3 py-2 rounded-lg text-sm ${
                bookingStatus === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
              }`}>
                {bookingMsg}
              </div>
            )}

            <button
              onClick={handleBook}
              disabled={bookingStatus === 'loading'}
              className="w-full bg-brand-green hover:bg-brand-light text-white py-3 rounded-xl font-bold disabled:opacity-50"
            >
              {bookingStatus === 'loading' ? '提交中...' : '确认预约'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
