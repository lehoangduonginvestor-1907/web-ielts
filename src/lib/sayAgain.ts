// Vòng "nói lại" của Speaking: nghe đoạn gốc → nghe câu mẫu → tự nói lại → nghe so hai bản.
// App không chấm phát âm: người học tự so bằng tai.
import type { SpeakingAttempt, SpeakingFeedback, SpeakingSentenceFix } from './types';
import { normText, pickFocus } from './revision';

/**
 * Khoá của một câu sửa, tính từ nội dung (không phải số thứ tự): chấm lại buổi nói thì danh sách câu đổi,
 * dấu "đã nói lại" không được dính nhầm sang câu khác.
 */
export function fixKey(f: Pick<SpeakingSentenceFix, 'original' | 'improved'>): string {
  const s = `${normText(f.original)}→${normText(f.improved)}`;
  // cyrb53: băm 53 bit, đủ để không trùng trong vài chục câu mỗi buổi
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Khoá trong audioStore của bản ghi nói lại (mỗi câu giữ bản mới nhất). */
export const takeId = (attemptId: string, key: string) => `${attemptId}:say:${key}`;

/** Hai câu nên nói lại trước, cùng cách chọn với Writing. */
export const pickFocusUtterances = (fb: SpeakingFeedback, n = 2): number[] =>
  pickFocus(fb.utteranceFixes, f => fb.scores[f.criterion] ?? fb.scores.overall, n);

/** Đã nói lại bao nhiêu câu trong bản chấm hiện tại. */
export function resaidCount(a: Pick<SpeakingAttempt, 'feedback' | 'resaid'>): { done: number; total: number } {
  const fixes = a.feedback?.utteranceFixes ?? [];
  return { done: fixes.filter(f => a.resaid?.[fixKey(f)]).length, total: fixes.length };
}

/** "m:ss" (có thể kèm ngoặc vuông như Gemini hay viết) → giây; null nếu thiếu hoặc sai dạng. */
export function parseTs(ts?: string): number | null {
  const m = ts?.match(/^\s*\[?(\d+):([0-5]?\d)(?![\d:])/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * Đoạn của câu gốc trong file ghi âm. Bản chấm chỉ cho mốc bắt đầu, nên độ dài ước theo số từ
 * (người học nói khoảng 1,8 từ/giây), dư một chút để không cụt câu. null = không có mốc dùng được.
 */
export function clipRange(f: Pick<SpeakingSentenceFix, 'at' | 'original'>, sessionSeconds = 0): { from: number; to: number } | null {
  const at = parseTs(f.at);
  if (at === null || (sessionSeconds > 0 && at > sessionSeconds + 5)) return null;
  const words = f.original.trim().split(/\s+/).length;
  const len = Math.min(25, Math.max(4, words / 1.8 + 2));
  return { from: Math.max(0, at - 1), to: Math.round((at + len) * 10) / 10 };
}
