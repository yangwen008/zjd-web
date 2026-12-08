'use client';

import { useEffect, useState } from 'react';

// Haversine 公式计算两点距离（公里）
function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function AssetDistance({
  lat,
  lng,
}: {
  lat?: number | string | null;
  lng?: number | string | null;
}) {
  const [dist, setDist] = useState<string>('');

  useEffect(() => {
    const la = Number(lat);
    const ln = Number(lng);
    if (!la || !ln || typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const d = haversine(pos.coords.latitude, pos.coords.longitude, la, ln);
        setDist(d < 1 ? `${Math.round(d * 1000)}m` : `${d.toFixed(1)}km`);
      },
      () => setDist('未授权'),
      { timeout: 5000, maximumAge: 60000 }
    );
  }, [lat, lng]);

  if (!lat || !lng) return <span className="text-lg font-bold text-gray-400">-</span>;
  return <span className="text-lg font-bold text-gray-900">{dist || '定位中…'}</span>;
}
