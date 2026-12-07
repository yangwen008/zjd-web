'use client';

// 单个「立即预约」按钮：通过自定义事件通知 BookingWidget 打开弹窗并预选服务
// 独立为客户端组件，使所在 Services 列表仍可在服务端渲染（SEO 友好）
export default function BookServiceButton({ serviceName }: { serviceName: string }) {
  return (
    <button
      onClick={() => window.dispatchEvent(new CustomEvent('open-booking', { detail: serviceName }))}
      className="text-xs text-brand-green hover:underline mt-1"
    >
      立即预约 →
    </button>
  );
}
