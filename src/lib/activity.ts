import type { DayLog } from './types';

// Tách khỏi store.ts ('use client') để route phía máy chủ dùng chung được.

/** Ngày có học: một phần đề, một lượt luyện, một bài học, 10 thẻ từ hoặc 10 phút. */
export const isActive = (d?: DayLog) =>
  !!d && (d.units >= 1 || (d.drills ?? 0) >= 1 || (d.lessons ?? 0) >= 1 || d.cards >= 10 || d.seconds >= 600);
