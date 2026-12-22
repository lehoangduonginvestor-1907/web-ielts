'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Gift, Snowflake } from 'lucide-react';
import type { Store } from '@/lib/types';
import { NOEL, type Season } from '@/lib/season';
import { claimGift } from '@/lib/store';
import { MascotDuo } from '../Mascots';
import { GiftBox, Snow, WinterScene } from './Scene';

/** Thẻ sự kiện ở trang Today: mở quà (vé nghỉ) và vào xem Wrapped. */
export default function NoelCard({ store, season }: { store: Store; season: Season }) {
  const [previewOpen, setPreviewOpen] = useState(false); // xem trước: chỉ mở nắp hộp, không cộng vé
  const open = season.preview ? previewOpen : !!store.gifts?.[season.id];
  const freezes = store.freezes + (season.preview && previewOpen ? NOEL.freezes : 0);

  const unwrap = () => {
    if (season.preview) setPreviewOpen(true);
    else claimGift(season.id, NOEL.freezes);
  };

  return (
    <div>
      <section data-event="noel" className="noel-card" aria-label="Christmas gift">
        <WinterScene className="absolute right-0 bottom-0 h-40 w-full sm:h-64 sm:w-auto" />
        <Snow count={16} className="absolute right-0 bottom-0 h-40 w-full sm:h-full sm:w-[48%]" />
        <div className="relative p-5 pb-40 sm:min-h-64 sm:max-w-[54%] sm:p-7">
          <h2 className="font-serif text-[25px] leading-tight font-semibold sm:text-[28px]">
            {open ? `Your gift: ${NOEL.freezes} Streak Freezes` : 'Seal and Hedgehog left you a gift'}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[#d7e5e0]">
            {open ? (
              <>
                <Snowflake size={14} className="mr-1 inline align-[-2px]" />
                {freezes > 0 ? (
                  <>
                    You have <span className="num font-semibold text-[#fdf6e9]">{freezes}</span> ready. One is used automatically when you miss a
                    day, so enjoy the holiday.
                  </>
                ) : (
                  'They have all been used to keep your streak safe. Seven days in a row earns a new one.'
                )}
              </>
            ) : (
              'Open it any time until 31 December. It will look after your streak while you rest.'
            )}
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            {!open && (
              <button type="button" onClick={unwrap} className="noel-btn bg-[#f7b538] text-[#3b2e28] hover:bg-[#ffc95c]">
                <Gift size={16} /> Open your gift
              </button>
            )}
            <Link
              href="/wrapped"
              className={`noel-btn ${open ? 'bg-[#f7b538] text-[#3b2e28] hover:bg-[#ffc95c]' : 'border border-[#fdf6e9]/45 hover:bg-[#fdf6e9]/12'}`}
            >
              See your {season.year} Wrapped <ArrowRight size={16} />
            </Link>
          </div>
        </div>
        <div className="pointer-events-none absolute right-[72px] bottom-2 flex items-end sm:right-20">
          <GiftBox open={open} size={54} className="-mr-1 mb-0.5" />
          <MascotDuo size={172} mood={open ? 'done' : 'study'} />
        </div>
      </section>
      {season.preview && <p className="mt-2 text-xs text-muted">Preview: opening the gift here does not change any saved data.</p>}
    </div>
  );
}
