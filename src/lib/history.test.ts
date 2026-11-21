import { describe, expect, it } from 'vitest';
import { attemptHref, testHistory, writingHistory } from './history';
import type { WritingAttempt } from './types';
import { DAY, attempt, emptyStore } from '@/test/factories';

const T0 = Date.UTC(2026, 10, 1);

describe('testHistory', () => {
  it('keeps every attempt on the test, newest first, including redos', () => {
    const first = attempt({ finishedAt: T0, units: [1], from: 1, to: 13, wrong: [2] });
    const redo = attempt({ finishedAt: T0 + DAY, units: [1], from: 1, to: 13 });
    const full = attempt({ finishedAt: T0 + 2 * DAY, units: [1, 2, 3], untimed: true });
    const otherPassage = attempt({ finishedAt: T0 + 3 * DAY, units: [2], from: 14, to: 26 });
    const otherTest = attempt({ finishedAt: T0 + 4 * DAY, testId: 'c17t2', units: [1], from: 1, to: 13 });
    const s = emptyStore({ attempts: [first, redo, full, otherPassage, otherTest] });

    const h = testHistory(s, 'c17t1', 'reading', [1]);
    expect(h.map(x => x.id)).toEqual([full.id, redo.id, first.id]);
    expect(h[0]).toMatchObject({ title: 'Full test', score: '40/40', tags: ['Exam', 'No time limit'] });
    expect(h[2]).toMatchObject({ title: 'Passage 1', score: '12/13' });
  });

  it('links retries and drills back to the same focused questions', () => {
    const retry = attempt({ id: 'r1', units: [1], focus: [3, 5], from: 3, to: 5 });
    expect(attemptHref(retry)).toBe('/test/c17t1/reading?p=1&focus=3,5&attempt=r1');
    const drill = attempt({ id: 'd1', skill: 'listening', units: [2], focus: [11, 12], drill: true });
    expect(attemptHref(drill)).toBe('/test/c17t1/listening?p=2&focus=11,12&drill=1&attempt=d1');
  });
});

describe('writingHistory', () => {
  it('lists every essay on a prompt with its band, ungraded ones included', () => {
    const w = (id: string, finishedAt: number, overall?: number): WritingAttempt => ({
      id,
      promptId: 'p1',
      task: 'task2',
      mode: 'exam',
      startedAt: finishedAt - 2400_000,
      finishedAt,
      seconds: 2400,
      text: 'x',
      wordCount: 260,
      ...(overall !== undefined ? { feedback: { scores: { task: 6, cc: 6, lr: 6, gra: 6, overall } } as WritingAttempt['feedback'] } : {}),
    });
    const s = emptyStore({ writingAttempts: [w('w1', T0, 6), w('w2', T0 + DAY), { ...w('w3', T0 + 2 * DAY, 6.5), promptId: 'p2' }] });
    const h = writingHistory(s, 'p1');
    expect(h.map(x => [x.id, x.score])).toEqual([
      ['w2', 'Ungraded'],
      ['w1', '6.0'],
    ]);
  });
});
