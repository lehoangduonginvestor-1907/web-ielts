// Thi thử Writing đủ 60 phút: Task 1 + Task 2 trong một phòng, dùng chung đồng hồ, nộp thành hai bài chấm riêng.
import type { WritingAttempt, WritingPrompt } from './types';

export const MOCK_DRAFT_KEY = '__mock60';
export const MOCK_SECONDS = 60 * 60;
/** Gợi ý chia giờ như đề thật: khoảng 20 phút cho Task 1. */
export const MOCK_T1_HINT_SECONDS = 20 * 60;

export interface MockPair {
  key: string;
  label: string;
  t1: string;
  t2: string;
}

/** Các cặp đề cùng một bài Cambridge (có đủ Task 1 và Task 2). */
export function mockPairs(prompts: WritingPrompt[]): MockPair[] {
  const out: MockPair[] = [];
  const seen = new Set<string>();
  for (const p of prompts) {
    if (!p.book || !p.test) continue;
    const key = `${p.book}-${p.test}`;
    if (seen.has(key)) continue;
    const t1 = prompts.find(x => x.task === 'task1' && x.book === p.book && x.test === p.test);
    const t2 = prompts.find(x => x.task === 'task2' && x.book === p.book && x.test === p.test);
    if (!t1 || !t2) continue;
    seen.add(key);
    out.push({ key, label: `Cambridge ${p.book} · Test ${p.test}`, t1: t1.id, t2: t2.id });
  }
  return out.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
}

/**
 * Band Writing chung: Task 2 tính gấp đôi Task 1, làm tròn tới 0,5 gần nhất
 * (x,25 lên x,5; x,75 lên x+1, như cách IELTS làm tròn band).
 */
export function mockWritingBand(t1: number, t2: number): number {
  const raw = (t1 + 2 * t2) / 3;
  return Math.round(raw * 2 + 1e-9) / 2;
}

/** Hai bài của một lượt thi 60 phút (tìm theo mockId). */
export function mockAttempts(list: WritingAttempt[], mockId: string) {
  const mine = list.filter(a => a.mockId === mockId);
  return { t1: mine.find(a => a.task === 'task1'), t2: mine.find(a => a.task === 'task2') };
}
