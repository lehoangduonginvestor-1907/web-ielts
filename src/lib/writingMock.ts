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

/** Các cặp đề thi 60 phút: cùng một bài Cambridge, rồi tới các bộ đề tự soạn (cùng `mockSet`). */
export function mockPairs(prompts: WritingPrompt[]): MockPair[] {
  const keyOf = (p: WritingPrompt) => (p.book && p.test ? `${p.book}-${p.test}` : p.mockSet ? `set-${p.mockSet}` : null);
  const out: MockPair[] = [];
  const seen = new Set<string>();
  for (const p of prompts) {
    const key = keyOf(p);
    if (!key || seen.has(key)) continue;
    const t1 = prompts.find(x => x.task === 'task1' && keyOf(x) === key);
    const t2 = prompts.find(x => x.task === 'task2' && keyOf(x) === key);
    if (!t1 || !t2) continue;
    seen.add(key);
    out.push({ key, label: p.mockSet ? `SealIELTS · Set ${p.mockSet}` : `Cambridge ${p.book} · Test ${p.test}`, t1: t1.id, t2: t2.id });
  }
  return out.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
}

/** Cặp đề nên thi tiếp: cả hai đề chưa từng viết; hết thì cặp chưa dùng để thi; hết nữa thì cặp đầu. */
export function suggestPair(pairs: MockPair[], attempts: WritingAttempt[]): MockPair | undefined {
  const fresh = (used: Set<string>) => pairs.find(p => !used.has(p.t1) && !used.has(p.t2));
  return (
    fresh(new Set(attempts.map(a => a.promptId))) ?? fresh(new Set(attempts.filter(a => a.mockId).map(a => a.promptId))) ?? pairs[0]
  );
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
