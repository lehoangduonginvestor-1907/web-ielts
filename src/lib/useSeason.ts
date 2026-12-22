'use client';

import { useSyncExternalStore } from 'react';
import { dayKey } from './dates';
import { useNow } from './hooks';
import { previewSeason, seasonOn, type Season } from './season';

// Xem trước sự kiện khi chưa tới ngày: mở /?event=noel (tắt bằng /?event=off). Nhớ trong tab này thôi.
const PREVIEW_KEY = 'deu:event-preview';

function readPreview(): boolean {
  const q = new URLSearchParams(window.location.search).get('event');
  try {
    if (q === 'noel') sessionStorage.setItem(PREVIEW_KEY, '1');
    else if (q === 'off') sessionStorage.removeItem(PREVIEW_KEY);
    return sessionStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return q === 'noel';
  }
}

const noop = () => () => {};

/** Sự kiện đang diễn ra trên máy người học; null khi không có, và khi đang render phía server. */
export function useSeason(): Season | null {
  const now = useNow();
  const preview = useSyncExternalStore(noop, readPreview, () => false);
  if (!now) return null;
  const today = dayKey(now);
  return seasonOn(today) ?? (preview ? previewSeason(today) : null);
}
