// components/seo/JsonLd.tsx — 渲染 JSON-LD 结构化数据 script 标签（不可见，不影响页面显示）
export default function JsonLd({ data }: { data: object | object[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
