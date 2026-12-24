import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { attempt, emptyStore } from '@/test/factories';
import { weakestType } from './progress';

const TODAY = '2026-11-30';
const at = (d: string) => new Date(`${d}T10:00:00`).getTime();
/** Bài Reading 10 câu cùng dạng, sai `wrong` câu đầu. */
const set = (type: string, wrong: number, day: string) => {
  const nums = Array.from({ length: 10 }, (_, i) => i + 1);
  return attempt({ skill: 'reading', finishedAt: at(day), results: Object.fromEntries(nums.map(n => [n, n > wrong])), types: Object.fromEntries(nums.map(n => [n, type])) });
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(at(TODAY));
});
afterEach(() => vi.useRealTimers());

describe('weakestType', () => {
  it('returns the weakest type together with its lesson', () => {
    const s = emptyStore({ attempts: [set('Matching headings', 6, '2026-11-28'), set('Matching features', 4, '2026-11-28')] });
    expect(weakestType(s, TODAY)).toMatchObject({ type: 'Matching headings', pct: 40, lesson: { slug: 'r-headings' } });
  });

  it('ignores types at 70% or above and types without a lesson', () => {
    const s = emptyStore({ attempts: [set('Matching headings', 3, '2026-11-28'), set('Something new', 9, '2026-11-28')] });
    expect(weakestType(s, TODAY)).toBeNull();
  });

  it('drops a type once its latest questions are good, even if the older average is low', () => {
    const days = ['2026-11-24', '2026-11-25', '2026-11-27', '2026-11-28'];
    const attempts = [10, 10, 1, 1].map((wrong, i) => set('Matching headings', wrong, days[i]));
    expect(weakestType(emptyStore({ attempts }), TODAY)).toBeNull();
    expect(weakestType(emptyStore({ attempts: attempts.slice(0, 2) }), TODAY)?.pct).toBe(0);
  });

  it('does not change with work done today', () => {
    expect(weakestType(emptyStore({ attempts: [set('Matching headings', 8, TODAY)] }), TODAY)).toBeNull();
  });
});
