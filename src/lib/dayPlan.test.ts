import { describe, expect, it } from 'vitest';
import { attempt, emptyStore } from '@/test/factories';
import { lastDayWork, lastPractised, paceOf, planDay, type ShortOption, type SkillOption } from './dayPlan';
import type { DayLog, Store } from './types';

const TODAY = '2026-11-30';
const active: DayLog = { seconds: 0, units: 1, cards: 0 };
const store = (days: string[], goalMinutes = 30, created = '2026-11-01'): Store =>
  emptyStore({
    days: Object.fromEntries(days.map(d => [d, active])),
    profile: { name: 'A', target: 6.5, goalMinutes, createdAt: new Date(`${created}T09:00:00`).getTime() },
  });

describe('paceOf', () => {
  it('keeps the full goal for a new learner and for a steady one', () => {
    expect(paceOf(store([], 30, TODAY), TODAY)).toMatchObject({ comeback: false, easing: false, goal: 30 });
    expect(paceOf(store(['2026-11-28', '2026-11-29']), TODAY)).toMatchObject({ comeback: false, easing: false, goal: 30 });
  });

  it('turns into a comeback day exactly 3 days after the last study day', () => {
    expect(paceOf(store(['2026-11-28']), TODAY)).toMatchObject({ comeback: false, daysAway: 2 });
    expect(paceOf(store(['2026-11-27']), TODAY)).toMatchObject({ comeback: true, daysAway: 3, goal: 10 });
  });

  it('counts from sign-up when the learner has never studied', () => {
    expect(paceOf(store([], 30, '2026-11-20'), TODAY)).toMatchObject({ comeback: true, daysAway: 10 });
  });

  it('stays a comeback day after today’s work is logged', () => {
    expect(paceOf(store(['2026-11-20', TODAY]), TODAY).comeback).toBe(true);
  });

  it('ignores days that were opened but not studied', () => {
    const s = store(['2026-11-24']);
    s.days['2026-11-29'] = { seconds: 60, units: 0, cards: 0 };
    expect(paceOf(s, TODAY)).toMatchObject({ comeback: true, daysAway: 6 });
  });

  it('builds back up over the next two study days', () => {
    expect(paceOf(store(['2026-11-20', '2026-11-29'], 60), TODAY)).toMatchObject({ easing: true, goal: 30 });
    expect(paceOf(store(['2026-11-20', '2026-11-28', '2026-11-29'], 60), TODAY)).toMatchObject({ easing: true, goal: 45 });
    expect(paceOf(store(['2026-11-20', '2026-11-27', '2026-11-28', '2026-11-29'], 60), TODAY)).toMatchObject({ easing: false, goal: 60 });
  });

  it('never sets a goal above the learner’s own', () => {
    for (const days of [['2026-11-20'], ['2026-11-20', '2026-11-29'], ['2026-11-20', '2026-11-28', '2026-11-29']])
      expect(paceOf(store(days, 20), TODAY).goal).toBeLessThanOrEqual(20);
  });
});

const skills = (done: string[] = []): SkillOption[] =>
  ([['listening', 10], ['reading', 20], ['writing', 20], ['speaking', 10]] as const).map(([key, mins]) => ({ key, mins, done: done.includes(key) }));
const vocab = (patch: Partial<ShortOption> = {}): ShortOption => ({ key: 'vocab', mins: 8, spent: 0, left: true, divisible: true, countsAsDay: true, ready: true, ...patch });
const mistakes = (patch: Partial<ShortOption> = {}): ShortOption => ({ key: 'mistakes', mins: 40, spent: 0, left: true, divisible: true, countsAsDay: true, ready: true, ...patch });
const lesson = (patch: Partial<ShortOption> = {}): ShortOption => ({ key: 'lesson', mins: 7, spent: 0, left: true, divisible: false, countsAsDay: true, ready: true, ...patch });
const last = { listening: 4, reading: 3, writing: 2, speaking: 1 };
const plan = (o: Partial<Parameters<typeof planDay>[0]> & { goal?: number; comeback?: boolean }) =>
  planDay({ skills: skills(), shorts: [vocab(), mistakes(), lesson()], last, today: TODAY, ...o, pace: { goal: o.goal ?? 30, comeback: !!o.comeback } });
const keys = (p: ReturnType<typeof planDay>) => p.map(x => x.key);

describe('planDay', () => {
  it('fits the goal whatever is due and whichever skill is next', () => {
    for (const goal of [10, 15, 20, 25, 30, 45, 60])
      for (const first of ['listening', 'reading', 'writing', 'speaking'] as const)
        for (const shorts of [[], [vocab()], [mistakes()], [lesson()], [vocab({ mins: 90 }), mistakes(), lesson()]]) {
          const p = plan({ goal, shorts, last: { ...last, [first]: 0 } });
          expect(p.length).toBeGreaterThan(0);
          expect(p.reduce((n, x) => n + x.mins, 0)).toBeLessThanOrEqual(goal);
        }
  });

  it('gives one skill, the least recent one, and one short task on a 30-minute goal', () => {
    const p = plan({});
    expect(p).toHaveLength(2);
    expect(p[0].key).toBe('speaking');
    expect(['vocab', 'mistakes']).toContain(p[1].key);
  });

  it('adds a second skill from a 45-minute goal', () => {
    expect(plan({ goal: 45 }).filter(x => skills().some(k => k.key === x.key))).toHaveLength(2);
  });

  it('takes turns between flashcards, mistakes and the weakest question type', () => {
    const shorts = [vocab(), mistakes(), lesson({ weak: true })];
    const picks = ['2026-11-28', '2026-11-29', '2026-11-30'].map(today => plan({ today, shorts })[1].key);
    expect(new Set(picks)).toEqual(new Set(['vocab', 'mistakes', 'lesson']));
  });

  it('only falls back to an ordinary lesson when nothing is due', () => {
    for (const today of ['2026-11-28', '2026-11-29', '2026-11-30']) {
      expect(plan({ today })[1].key).not.toBe('lesson');
      expect(plan({ today, shorts: [lesson()] })[1].key).toBe('lesson');
    }
  });

  it('does not switch to work that only came due during the day', () => {
    for (const today of ['2026-11-28', '2026-11-29', '2026-11-30'])
      expect(plan({ today, shorts: [vocab({ ready: false }), mistakes({ ready: false }), lesson()] })[1].key).toBe('lesson');
  });

  it('counts a different skill done today instead of asking for the planned one too', () => {
    const p = plan({ skills: skills(['reading']), shorts: [] });
    expect(p).toEqual([{ key: 'reading', mins: 20, done: true }]);
  });

  it('finishes a big backlog at the planned share, not at zero', () => {
    const at = (spent: number) => plan({ shorts: [mistakes({ spent })] })[1];
    expect(at(0)).toEqual({ key: 'mistakes', mins: 10, done: false });
    expect(at(6).done).toBe(false);
    expect(at(10).done).toBe(true);
  });

  it('stays finished when the learner goes on to do more', () => {
    const shorts = [vocab({ mins: 30, spent: 5 })];
    for (const done of [['reading'], ['reading', 'listening'], ['reading', 'listening', 'speaking']])
      expect(plan({ goal: 25, skills: skills(done), shorts }).every(x => x.done)).toBe(true);
  });

  it('gives exactly one task of at most 10 minutes on a comeback day', () => {
    for (const shorts of [[], [vocab({ mins: 90 })], [mistakes()], [lesson()]]) {
      const p = plan({ comeback: true, goal: 10, shorts });
      expect(p).toHaveLength(1);
      expect(p[0].mins).toBeLessThanOrEqual(10);
    }
  });

  it('skips a comeback task too small to count as a study day', () => {
    expect(keys(plan({ comeback: true, goal: 10, shorts: [vocab({ mins: 3, countsAsDay: false })] }))).toEqual(['listening']);
  });

  it('varies the comeback task from the last study day', () => {
    const shorts = [vocab(), lesson()];
    const first = (lastWork: Parameters<typeof planDay>[0]['lastWork']) => plan({ comeback: true, goal: 10, shorts, lastWork })[0].key;
    expect(first([])).toBe('vocab');
    expect(first(['vocab'])).toBe('listening');
    expect(first(['vocab', 'listening'])).toBe('lesson');
  });

  it('accepts whatever the learner chose to do on a comeback day', () => {
    expect(plan({ comeback: true, goal: 10, skills: skills(['writing']) })).toEqual([{ key: 'writing', mins: 20, done: true }]);
  });

  it('returns nothing when there is nothing to do', () => {
    expect(plan({ skills: [], shorts: [] })).toEqual([]);
    expect(plan({ skills: [], shorts: [], comeback: true })).toEqual([]);
  });
});

describe('lastPractised', () => {
  it('ignores today, retries and unfinished attempts', () => {
    const at = (d: string) => new Date(`${d}T10:00:00`).getTime();
    const s = emptyStore({
      attempts: [
        attempt({ skill: 'reading', finishedAt: at('2026-11-20') }),
        attempt({ skill: 'reading', finishedAt: at('2026-11-25'), focus: [1] }),
        attempt({ skill: 'reading', finishedAt: at('2026-11-26'), incomplete: true }),
        attempt({ skill: 'reading', finishedAt: at(TODAY) }),
      ],
    });
    expect(lastPractised(s, TODAY)).toEqual({ listening: 0, reading: at('2026-11-20'), writing: 0, speaking: 0 });
  });
});

describe('lastDayWork', () => {
  it('lists what was done on the last study day only', () => {
    const at = (d: string) => new Date(`${d}T10:00:00`).getTime();
    const s = store(['2026-11-20', '2026-11-25']);
    s.days['2026-11-25'] = { seconds: 0, units: 1, cards: 12, drills: 1 };
    s.attempts = [
      attempt({ skill: 'reading', finishedAt: at('2026-11-20') }),
      attempt({ skill: 'listening', finishedAt: at('2026-11-25') }),
      attempt({ skill: 'reading', finishedAt: at('2026-11-25'), focus: [1], drill: true }),
    ];
    expect(lastDayWork(s, TODAY)).toEqual(['listening', 'vocab', 'drill']);
  });
});
