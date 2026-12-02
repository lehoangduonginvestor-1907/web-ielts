'use client';

import { usePathname } from 'next/navigation';
import { useSeason } from '@/lib/useSeason';
import { FairyLights, Snow } from './Scene';

// Khoác giao diện mùa lễ lên các trang chính (bảng màu, dây đèn, mũ cho linh vật: xem phần "Giáng sinh" trong globals.css).
// Phòng làm bài nằm ngoài layout này nên giữ nguyên, và tuyết chỉ rơi ở trang Today để không gây xao nhãng lúc học.
export default function SeasonShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const on = !!useSeason()?.themed;
  return (
    <div className="season-shell" data-event={on ? 'noel' : undefined}>
      {on && <FairyLights className="season-lights" />}
      {on && path === '/' && <Snow className="fixed inset-0" />}
      {children}
    </div>
  );
}
