'use client';

import { useEffect, useRef } from 'react';
import { emitCelebration } from '@/lib/celebrate';
import { useStore } from '@/lib/store';
import type { Store } from '@/lib/types';
import { newWins } from '@/lib/wins';

/** Watches saved progress and celebrates real improvement: a new best band, a stronger question type, a milestone. */
export default function ProgressWins() {
  const store = useStore();
  const prev = useRef<Store | null>(null);
  useEffect(() => {
    if (!store) return;
    const before = prev.current;
    prev.current = store;
    if (!before || before === store) return;
    for (const w of newWins(before, store)) emitCelebration({ kind: 'win', character: 'seal', ...w, badge: 'star', sfx: 'celebrate' });
  }, [store]);
  return null;
}
