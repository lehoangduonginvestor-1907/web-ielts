// Hình vẽ sách tranh cho sự kiện Giáng sinh: cảnh đêm tuyết, hộp quà, dây đèn, tuyết rơi. Màu và nét theo Mascots.tsx.
import type { CSSProperties } from 'react';

const INK = '#3b2e28';
const SNOW = '#f3f7f5';

function Pine({ x, y, s = 1, lit = false }: { x: number; y: number; s?: number; lit?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-4" y="-8" width="8" height="10" fill="#6e4934" stroke={INK} strokeWidth="1.6" />
      <path d="M-30 -8 Q0 -2 30 -8 L14 -32 L-14 -32 Z" fill="#2a6b52" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M-23 -29 Q0 -23 23 -29 L10 -52 L-10 -52 Z" fill="#33795e" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M-16 -49 Q0 -44 16 -49 L0 -76 Z" fill="#3f8a6c" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      {lit ? (
        <g>
          <path
            className="m-twinkle"
            d="M0 -90 L3 -81 L12 -81 L5 -75.5 L7.5 -67 L0 -72 L-7.5 -67 L-5 -75.5 L-12 -81 L-3 -81 Z"
            fill="#f7b538"
            stroke={INK}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <g stroke={INK} strokeWidth="1.2">
            <circle cx="-15" cy="-14" r="3.6" fill="#ec7457" />
            <circle cx="3" cy="-12" r="3.6" fill="#f7b538" />
            <circle cx="17" cy="-16" r="3.6" fill="#cfe3e8" />
            <circle cx="-8" cy="-35" r="3.4" fill="#f7b538" />
            <circle cx="9" cy="-36" r="3.4" fill="#ec7457" />
            <circle cx="0" cy="-54" r="3" fill="#cfe3e8" />
          </g>
        </g>
      ) : (
        <g fill={SNOW}>
          <path d="M-7 -64 L0 -76 L7 -64 Q3 -60 0 -64 Q-4 -60 -7 -64 Z" />
          <path d="M-13 -46 Q-8 -41 -4 -46 Q0 -41 5 -46 Q10 -41 14 -47 L10 -52 L-10 -52 Z" opacity="0.85" />
        </g>
      )}
    </g>
  );
}

/** Đêm tuyết: đồi, thông, nhà nhỏ sáng đèn. Nền trong suốt để đặt lên nền đêm. */
export function WinterScene({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 520 240" preserveAspectRatio="xMaxYMax slice" className={className} aria-hidden="true">
      <path d="M444 24 A24 24 0 1 0 466 58 A20 20 0 0 1 444 24 Z" fill="#fbe7b2" />
      <g fill="#fbe7b2">
        {[[60, 60, 1.6], [130, 34, 2], [196, 72, 1.5], [252, 28, 1.8], [318, 58, 1.5], [372, 24, 2], [492, 88, 1.8], [402, 92, 1.3]].map(([x, y, r]) => (
          <circle key={`${x}`} cx={x} cy={y} r={r} />
        ))}
      </g>
      <path d="M60 240 Q170 150 290 168 T520 128 L520 240 Z" fill="#2c5d5d" />
      <Pine x={322} y={190} s={0.82} />
      <Pine x={434} y={184} s={0.6} />
      <path d="M110 240 Q180 186 300 190 T520 172 L520 240 Z" fill="#c6dbdc" />
      {/* Nhà nhỏ */}
      <g transform="translate(204 137)" stroke={INK} strokeWidth="1.8" strokeLinejoin="round">
        <rect x="46" y="4" width="10" height="20" fill="#a3503d" />
        <rect x="6" y="28" width="62" height="36" fill="#b9694a" />
        <path d="M-4 31 L37 2 L78 31 Q70 37 62 31 Q54 38 45 32 Q36 38 28 32 Q20 38 12 32 Q4 37 -4 31 Z" fill={SNOW} />
        <rect x="14" y="39" width="14" height="13" rx="1.5" fill="#fbd46d" />
        <path d="M21 39 V52 M14 45.5 H28" strokeWidth="1.2" />
        <path d="M42 64 V47 Q49 40 56 47 V64 Z" fill="#6e4934" />
        <circle cx="52" cy="56" r="1.2" fill="#f7b538" stroke="none" />
      </g>
      <path d="M140 240 Q230 203 340 206 T520 198 L520 240 Z" fill={SNOW} />
      <Pine x={482} y={212} s={1.12} lit />
    </svg>
  );
}

/** Hộp quà: nắp bật lên khi mở. */
export function GiftBox({ open, size = 64, className = '' }: { open: boolean; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={`gift-box ${open ? 'is-open' : ''} ${className}`} aria-hidden="true">
      <ellipse cx="32" cy="59" rx="23" ry="3.5" fill="rgb(59 46 40 / 0.14)" />
      {open && (
        <g fill="#f7b538" stroke={INK} strokeWidth="1">
          <path className="m-twinkle" d="M32 6 L34 12 L40 14 L34 16 L32 22 L30 16 L24 14 L30 12 Z" />
          <path className="m-twinkle" style={{ animationDelay: '0.4s' }} d="M48 14 L49.3 18 L53 19 L49.3 20.2 L48 24 L46.7 20.2 L43 19 L46.7 18 Z" />
        </g>
      )}
      <g stroke={INK} strokeWidth="1.9" strokeLinejoin="round">
        <rect x="12" y="30" width="40" height="28" rx="2.5" fill="#c5363f" />
        <rect x="27.5" y="30" width="9" height="28" fill="#f7b538" />
        <g className="gift-lid">
          <path d="M32 21 C24 8 13 13 18 20 Q22 24 32 22 Z" fill="#f7b538" />
          <path d="M32 21 C40 8 51 13 46 20 Q42 24 32 22 Z" fill="#f7b538" />
          <rect x="8.5" y="21.5" width="47" height="11" rx="2.5" fill="#d9525a" />
          <rect x="27" y="21.5" width="10" height="11" fill="#f7b538" />
        </g>
      </g>
    </svg>
  );
}

/** Dây đèn nháy chạy hết chiều ngang. Hai lớp bóng sáng xen kẽ. */
export function FairyLights({ className = '' }: { className?: string }) {
  const bulbs = (xs: [number, string][]) =>
    xs.map(([x, fill]) => <path key={x} d={`M${x - 3.2} 13 Q${x} 9 ${x + 3.2} 13 Q${x + 3.6} 19 ${x} 22 Q${x - 3.6} 19 ${x - 3.2} 13 Z`} fill={fill} />);
  const a: [number, string][] = [[15, '#f7b538'], [75, '#4f9c7d']];
  const b: [number, string][] = [[45, '#d9525a'], [105, '#7fb6c4']];
  return (
    <svg className={className} width="100%" height="26" aria-hidden="true">
      <defs>
        <pattern id="lights-wire" width="120" height="26" patternUnits="userSpaceOnUse">
          <path d="M0 2 Q30 18 60 2 Q90 18 120 2" fill="none" stroke="#2a5a4a" strokeWidth="1.6" />
          <g fill="#2a5a4a">
            {[15, 45, 75, 105].map(x => (
              <rect key={x} x={x - 2} y="7.5" width="4" height="4.5" rx="1" />
            ))}
          </g>
          <g opacity="0.45">
            {bulbs(a)}
            {bulbs(b)}
          </g>
        </pattern>
        <pattern id="lights-a" width="120" height="26" patternUnits="userSpaceOnUse">
          {bulbs(a)}
        </pattern>
        <pattern id="lights-b" width="120" height="26" patternUnits="userSpaceOnUse">
          {bulbs(b)}
        </pattern>
      </defs>
      <rect width="100%" height="26" fill="url(#lights-wire)" />
      <rect className="lights-on" width="100%" height="26" fill="url(#lights-a)" />
      <rect className="lights-on lights-late" width="100%" height="26" fill="url(#lights-b)" />
    </svg>
  );
}

// Vị trí bông tuyết tính sẵn (rải đều, không ngẫu nhiên) để mỗi lần render giống nhau
const FLAKES = Array.from({ length: 30 }, (_, i) => ({
  left: `${(i * 37 + 5) % 100}%`,
  size: 4 + ((i * 5) % 6),
  dur: 11 + ((i * 7) % 9),
  delay: -((i * 13) % 20),
  drift: ((i * 29) % 60) - 30,
}));

/** Tuyết rơi phía sau nội dung; tự tắt khi máy đặt giảm chuyển động. */
export function Snow({ count = FLAKES.length, className = '' }: { count?: number; className?: string }) {
  return (
    <div className={`snow ${className}`} aria-hidden="true">
      {FLAKES.slice(0, count).map(f => (
        <i
          key={f.left}
          style={
            {
              left: f.left,
              width: f.size,
              height: f.size,
              animationDuration: `${f.dur}s`,
              animationDelay: `${f.delay}s`,
              '--drift': `${f.drift}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
