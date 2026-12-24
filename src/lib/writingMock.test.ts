import { describe, expect, it } from 'vitest';
import { mockAttempts, mockPairs, mockWritingBand, suggestPair, type MockPair } from './writingMock';
import { WRITING_PROMPTS } from './writingPrompts';
import type { WritingAttempt } from './types';

describe('mockWritingBand', () => {
  it('weights Task 2 double and rounds to the nearest half band', () => {
    expect(mockWritingBand(6, 7)).toBe(6.5); // 6.67
    expect(mockWritingBand(7, 7)).toBe(7);
    expect(mockWritingBand(6.5, 7)).toBe(7); // 6.83
    expect(mockWritingBand(5, 7)).toBe(6.5); // 6.33 → 6.5
    expect(mockWritingBand(8, 6.5)).toBe(7); // 7.0
    expect(mockWritingBand(6, 6.5)).toBe(6.5); // 6.33
  });
});

describe('mockPairs', () => {
  it('pairs Task 1 and Task 2 from the same Cambridge test or the same original set', () => {
    const pairs = mockPairs(WRITING_PROMPTS);
    expect(pairs.length).toBeGreaterThan(0);
    for (const p of pairs) {
      const t1 = WRITING_PROMPTS.find(x => x.id === p.t1)!;
      const t2 = WRITING_PROMPTS.find(x => x.id === p.t2)!;
      expect(t1.task).toBe('task1');
      expect(t2.task).toBe('task2');
      expect([t1.book, t1.test, t1.mockSet]).toEqual([t2.book, t2.test, t2.mockSet]);
    }
  });
  it('uses every prompt in exactly one pair', () => {
    const used = mockPairs(WRITING_PROMPTS).flatMap(p => [p.t1, p.t2]);
    expect([...used].sort()).toEqual(WRITING_PROMPTS.map(p => p.id).sort());
  });
});

describe('suggestPair', () => {
  const pairs: MockPair[] = [1, 2, 3].map(n => ({ key: `${n}`, label: '', t1: `a${n}`, t2: `b${n}` }));
  const did = (promptId: string, mockId?: string) => ({ promptId, mockId }) as WritingAttempt;

  it('prefers a pair with no prompt the learner has already written', () => {
    expect(suggestPair(pairs, [])?.key).toBe('1');
    expect(suggestPair(pairs, [did('b1')])?.key).toBe('2');
  });
  it('then a pair not used in a 60-minute test, then the first one', () => {
    const all = pairs.flatMap(p => [did(p.t1), did(p.t2)]);
    expect(suggestPair(pairs, [...all, did('a1', 'm'), did('b1', 'm')])?.key).toBe('2');
    expect(suggestPair(pairs, pairs.flatMap(p => [did(p.t1, 'm'), did(p.t2, 'm')]))?.key).toBe('1');
  });
});

describe('mockAttempts', () => {
  it('finds both tasks of one sitting', () => {
    const a = (id: string, task: 'task1' | 'task2', mockId?: string) => ({ id, task, mockId }) as WritingAttempt;
    const r = mockAttempts([a('x', 'task1', 'm1'), a('y', 'task2', 'm1'), a('z', 'task2', 'm2'), a('q', 'task1')], 'm1');
    expect(r.t1?.id).toBe('x');
    expect(r.t2?.id).toBe('y');
  });
});
