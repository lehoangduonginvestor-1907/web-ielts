import { describe, expect, it } from 'vitest';
import { computeWrapped } from './wrapped';
import { attempt, emptyStore, word } from '@/test/factories';

const at = (m: number, d: number, h = 20) => new Date(2026, m - 1, d, h).getTime();

describe('computeWrapped', () => {
  it('is empty for a learner who has not started', () => {
    const w = computeWrapped(emptyStore(), 2026);
    expect(w).toMatchObject({ empty: true, firstDay: null, minutes: 0, streak: 0, strongest: null, nextUp: null, bands: [] });
  });

  it('adds up only the days of that year', () => {
    const w = computeWrapped(
      emptyStore({
        days: {
          '2025-12-31': { seconds: 6000, units: 1, cards: 50 },
          '2026-11-17': { seconds: 1200, units: 1, cards: 5 },
          '2026-11-18': { seconds: 3000, units: 0, cards: 20, lessons: 1 },
          '2026-11-20': { seconds: 60, units: 0, cards: 0 }, // quá ít: không tính là ngày học
        },
        frozenDays: ['2025-12-30', '2026-11-19'],
        words: [word('old', { addedAt: new Date(2025, 5, 1).getTime() }), word('new', { addedAt: at(11, 17) })],
      }),
      2026,
    );
    expect(w).toMatchObject({
      firstDay: '2026-11-17',
      activeDays: 2,
      minutes: 71,
      longestDay: { day: '2026-11-18', minutes: 50 },
      streak: 2,
      savedDays: 1,
      cards: 25,
      lessons: 1,
      words: 1,
      empty: false,
    });
  });

  it('does not call it a habit with fewer than 3 days or sessions', () => {
    const days = { '2026-11-17': { seconds: 1200, units: 1, cards: 0 } };
    const few = computeWrapped(emptyStore({ days, attempts: [attempt({ finishedAt: at(11, 17) })] }), 2026);
    expect(few.weekday).toBeNull();
    expect(few.dayPart).toBeNull();

    const many = computeWrapped(
      emptyStore({
        attempts: [attempt({ finishedAt: at(11, 1, 7) }), attempt({ finishedAt: at(11, 2, 23) }), attempt({ finishedAt: at(11, 3, 1) })],
      }),
      2026,
    );
    expect(many.dayPart).toBe('night');

    // Chia đều hai buổi: không buổi nào quá nửa nên không gọi tên
    const split = computeWrapped(
      emptyStore({ attempts: [7, 8, 20, 21].map((h, i) => attempt({ finishedAt: at(11, i + 1, h) })) }),
      2026,
    );
    expect(split.dayPart).toBeNull();
  });

  it('counts answered questions, leaving out blanks and abandoned sessions', () => {
    const w = computeWrapped(
      emptyStore({
        attempts: [
          attempt({ finishedAt: at(11, 1), from: 1, to: 10, wrong: [9, 10], blank: [10] }),
          attempt({ finishedAt: at(11, 2), from: 1, to: 10, incomplete: true }),
        ],
      }),
      2026,
    );
    expect(w.questions).toBe(9);
    expect(w.correct).toBe(8);
    expect(w.sessions.reading).toBe(1);
  });

  it('names a strongest type and a next focus only when they really differ', () => {
    // Câu lẻ: Note completion, câu chẵn: Multiple choice
    const of = (wrong: number[]) =>
      computeWrapped(emptyStore({ attempts: [attempt({ finishedAt: at(11, 1), from: 1, to: 10, wrong })] }), 2026);

    const mixed = of([2, 4]);
    expect(mixed.strongest).toMatchObject({ type: 'Note completion', ok: 5, all: 5 });
    expect(mixed.nextUp).toMatchObject({ type: 'Multiple choice', ok: 3, all: 5 });

    const even = of([]);
    expect(even.strongest).not.toBeNull();
    expect(even.nextUp).toBeNull();

    const allWrong = of([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(allWrong.strongest).toBeNull();
    expect(allWrong.nextUp).toBeNull();
  });

  it('shows the best band next to the first one, from mocks that count', () => {
    const wrong = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    const w = computeWrapped(
      emptyStore({
        attempts: [
          attempt({ testId: 'c17t1', finishedAt: at(11, 1), wrong: wrong(21) }), // 19/40 → 5.5
          attempt({ testId: 'c17t2', finishedAt: at(11, 8), wrong: wrong(13) }), // 27/40 → 6.5
          attempt({ testId: 'c17t2', finishedAt: at(11, 9) }), // làm lại đề cũ: không tính
        ],
      }),
      2026,
    );
    expect(w.bands).toEqual([{ skill: 'Reading', first: 5.5, best: 6.5, count: 2 }]);
  });
});
