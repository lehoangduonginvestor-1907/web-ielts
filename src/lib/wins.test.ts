import { describe, expect, it } from 'vitest';
import { attempt, emptyStore, word } from '@/test/factories';
import { newWins, typeGains } from './wins';
import type { Attempt, SpeakingAttempt, WritingAttempt } from './types';

/** Một bài 15 câu cùng dạng, đúng `ok` câu. */
const set = (ok: number, at: number, patch: Partial<Attempt> = {}) =>
  attempt({
    testId: `c17t${at}`,
    units: [1],
    mode: 'practice',
    finishedAt: at,
    results: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 1, i < ok])),
    types: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 1, 'Matching headings'])),
    ...patch,
  });
const essay = (overall: number | null, patch: Partial<WritingAttempt> = {}) =>
  ({ id: `w${overall}`, promptId: 'p', finishedAt: 1, ...(overall === null ? {} : { feedback: { scores: { overall } } }), ...patch }) as unknown as WritingAttempt;

describe('typeGains', () => {
  it('compares the last 15 questions with the 15 before', () => {
    expect(typeGains(emptyStore({ attempts: [set(6, 1), set(12, 2)] }))).toEqual([{ skill: 'reading', type: 'Matching headings', from: 40, to: 80 }]);
  });

  it('stays quiet on small gains, drops and thin data', () => {
    expect(typeGains(emptyStore({ attempts: [set(8, 1), set(10, 2)] }))).toEqual([]);
    expect(typeGains(emptyStore({ attempts: [set(12, 1), set(6, 2)] }))).toEqual([]);
    expect(typeGains(emptyStore({ attempts: [set(12, 1)] }))).toEqual([]);
  });

  it('counts type drills but not retries of missed questions, whose answers were already seen', () => {
    expect(typeGains(emptyStore({ attempts: [set(6, 1), set(15, 2, { focus: [1] })] }))).toEqual([]);
    expect(typeGains(emptyStore({ attempts: [set(6, 1), set(15, 2, { focus: [1], drill: true })] }))).toHaveLength(1);
  });

  it('reads attempts in time order, whatever order a merge left them in', () => {
    expect(typeGains(emptyStore({ attempts: [set(12, 2), set(6, 1)] }))).toHaveLength(1);
  });
});

describe('newWins', () => {
  it('announces a question type once, when it first improves', () => {
    const a = emptyStore({ attempts: [set(6, 1)] });
    const b = emptyStore({ attempts: [set(6, 1), set(12, 2)] });
    expect(newWins(a, b).map(w => w.title)).toContain('Matching headings: 40% → 80%');
    expect(newWins(b, { ...b })).toEqual([]);
  });

  it('announces a new best band once the grade arrives, not on the first ever grade', () => {
    expect(newWins(emptyStore({ writingAttempts: [essay(null)] }), emptyStore({ writingAttempts: [essay(6)] })).some(w => w.title.startsWith('New best'))).toBe(false);
    const wins = newWins(emptyStore({ writingAttempts: [essay(6), essay(null)] }), emptyStore({ writingAttempts: [essay(6), essay(6.5)] }));
    expect(wins[0]).toEqual({ title: 'New best in Writing: Band 6.5', detail: 'Up from Band 6.0, your best until now.' });
  });

  it('does not count a revised essay as a new best', () => {
    const next = emptyStore({ writingAttempts: [essay(6), essay(7, { revisionOf: 'w6' })] });
    expect(newWins(emptyStore({ writingAttempts: [essay(6)] }), next).some(w => w.title.startsWith('New best'))).toBe(false);
  });

  it('announces a milestone but leaves streak milestones to the streak message', () => {
    const words = Array.from({ length: 25 }, (_, i) => word(`w${i}`));
    expect(newWins(emptyStore({ words: words.slice(1) }), emptyStore({ words })).map(w => w.title)).toEqual(['Milestone: Context Collector']);
    expect(newWins(emptyStore(), emptyStore({ days: { '2026-11-30': { seconds: 0, units: 1, cards: 0 } } }))).toEqual([]);
  });

  it('stays quiet when work arrives from another device or data is reset', () => {
    const many = emptyStore({ attempts: [set(6, 1), set(12, 2), set(12, 3)], speakingAttempts: [{ id: 's' } as SpeakingAttempt] });
    expect(newWins(emptyStore(), many)).toEqual([]);
    expect(newWins(many, emptyStore())).toEqual([]);
  });
});
