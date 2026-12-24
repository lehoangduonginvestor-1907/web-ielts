import { describe, expect, it } from 'vitest';
import { mergeStores } from './merge';
import { mistakeKey } from './mistakes';
import { attempt, DAY, emptyStore, word } from '@/test/factories';
import type { GrammarMistake, SpeakingAttempt, SpeakingFeedback, WritingAttempt, WritingFeedback } from './types';

const T0 = Date.UTC(2026, 10, 1);

describe('mergeStores', () => {
  it('keeps an event gift opened on only one device, minus the freezes already spent there', () => {
    const opened = emptyStore({ freezes: 4, gifts: { 'noel-2026': 3 }, frozenDays: ['2026-12-24'] }); // 2 + 3 − 1
    const other = emptyStore({ freezes: 2 });
    expect(mergeStores(opened, other)).toMatchObject({ freezes: 4, gifts: { 'noel-2026': 3 } });
    expect(mergeStores(other, opened)).toMatchObject({ freezes: 4, gifts: { 'noel-2026': 3 } });
    // Cả hai máy cùng mở: chỉ tính một lần
    const both = emptyStore({ freezes: 5, gifts: { 'noel-2026': 3 } });
    expect(mergeStores(both, both).freezes).toBe(5);
    // Không có quà: vẫn theo bản sau như trước
    expect(mergeStores(emptyStore({ freezes: 2 }), emptyStore({ freezes: 1 })).freezes).toBe(1);
  });

  it('drops Writing drafts (single, revision or 60-minute test) once that sitting was submitted on either device', () => {
    const T = Date.UTC(2026, 10, 30);
    const draft = (promptId: string) => ({ promptId, mode: 'exam' as const, text: 'x', stepTexts: [], seconds: 60, startedAt: T });
    const sub = (id: string, promptId: string, mockId?: string) => ({
      id,
      promptId,
      task: 'task2' as const,
      mode: 'exam' as const,
      startedAt: T,
      finishedAt: T + 3600_000,
      seconds: 3600,
      text: 'essay',
      wordCount: 1,
      ...(mockId ? { mockId } : {}),
    });
    const a = emptyStore({ writingDrafts: { __mock60: draft('__mock60'), p1: draft('p1'), p2: draft('p2') } });
    const b = emptyStore({ writingAttempts: [sub('w1', 'p9', 'm1'), sub('w2', 'p1')] });
    expect(Object.keys(mergeStores(a, b).writingDrafts ?? {})).toEqual(['p2']);
    expect(Object.keys(mergeStores(b, a).writingDrafts ?? {})).toEqual(['p2']);
  });

  describe('Writing & Speaking work graded on one device while the other still holds the ungraded copy', () => {
    const T = Date.UTC(2026, 11, 1);
    const essay = (patch: Partial<WritingAttempt> = {}): WritingAttempt => ({
      id: 'w1',
      promptId: 'p1',
      task: 'task2',
      mode: 'full',
      startedAt: T,
      finishedAt: T + 1000,
      seconds: 1,
      text: 'essay',
      wordCount: 1,
      ...patch,
    });
    const talk = (patch: Partial<SpeakingAttempt> = {}): SpeakingAttempt => ({
      id: 's1',
      topicId: 't1',
      mode: 'part1',
      parts: [1],
      startedAt: T,
      finishedAt: T + 1000,
      seconds: 1,
      transcript: [],
      ...patch,
    });
    const wFb = (overall: number) => ({ scores: { overall } }) as WritingFeedback;
    const sFb = (overall: number) => ({ scores: { overall } }) as SpeakingFeedback;

    it('keeps the grade and the "saved" marks whichever side is merged last', () => {
      const graded = emptyStore({
        writingAttempts: [essay({ feedback: wFb(6.5), addedVocab: true })],
        speakingAttempts: [talk({ feedback: sFb(6), addedMistakes: true, resaid: { a: 5 } })],
      });
      const stale = emptyStore({ writingAttempts: [essay()], speakingAttempts: [talk({ resaid: { b: 7 } })] });
      for (const out of [mergeStores(graded, stale), mergeStores(stale, graded)]) {
        expect(out.writingAttempts).toHaveLength(1);
        expect(out.writingAttempts![0]).toMatchObject({ feedback: { scores: { overall: 6.5 } }, addedVocab: true });
        expect(out.speakingAttempts).toHaveLength(1);
        expect(out.speakingAttempts![0]).toMatchObject({ feedback: { scores: { overall: 6 } }, addedMistakes: true, resaid: { a: 5, b: 7 } });
      }
    });

    it('lets the local grade win when both devices graded the same work', () => {
      const out = mergeStores(
        emptyStore({ writingAttempts: [essay({ feedback: wFb(6) })] }),
        emptyStore({ writingAttempts: [essay({ feedback: wFb(7) })] }),
      );
      expect(out.writingAttempts![0].feedback?.scores.overall).toBe(7);
    });

    it('keeps the review progress of a saved fix instead of an older copy', () => {
      const fix = (patch: Partial<GrammarMistake>): GrammarMistake => ({
        id: 'g1',
        sourceId: 'w1',
        skill: 'writing',
        original: 'a',
        improved: 'b',
        criterion: 'gra',
        reasonVi: '',
        addedAt: T,
        step: 0,
        due: T + DAY,
        ...patch,
      });
      const reviewed = emptyStore({ grammarMistakes: [fix({ step: 1, due: T + 4 * DAY })] });
      const stale = emptyStore({ grammarMistakes: [fix({})] });
      expect(mergeStores(reviewed, stale).grammarMistakes![0].step).toBe(1);
      expect(mergeStores(stale, reviewed).grammarMistakes![0].step).toBe(1);
    });

    it('keeps the further-along draft of the same essay, and a newer sitting over an older one', () => {
      const d = (text: string, seconds: number, startedAt = T) => ({ promptId: 'p1', mode: 'full' as const, text, stepTexts: [], seconds, startedAt });
      const store = (x: ReturnType<typeof d>) => emptyStore({ writingDrafts: { p1: x } });
      const long = store(d('one two three', 600));
      const short = store(d('one', 60));
      expect(mergeStores(long, short).writingDrafts!.p1.text).toBe('one two three');
      expect(mergeStores(short, long).writingDrafts!.p1.text).toBe('one two three');
      const fresh = store(d('restart', 5, T + DAY));
      expect(mergeStores(fresh, long).writingDrafts!.p1.text).toBe('restart');
    });
  });

  it('keeps attempts from both devices, in time order', () => {
    const a1 = attempt({ finishedAt: T0 + 2000 });
    const a2 = attempt({ finishedAt: T0 + 1000 });
    const shared = attempt({ finishedAt: T0 });
    const out = mergeStores(emptyStore({ attempts: [shared, a1] }), emptyStore({ attempts: [shared, a2] }));
    expect(out.attempts.map(a => a.id)).toEqual([shared.id, a2.id, a1.id]);
  });

  it('lets the local copy (y) win when both edited the same record', () => {
    const base = attempt({ finishedAt: T0 });
    const out = mergeStores(emptyStore({ attempts: [{ ...base, seconds: 10 }] }), emptyStore({ attempts: [{ ...base, seconds: 99 }] }));
    expect(out.attempts).toHaveLength(1);
    expect(out.attempts[0].seconds).toBe(99);
  });

  it('takes the larger value of every day counter so no study time is lost', () => {
    const out = mergeStores(
      emptyStore({ days: { '2026-11-20': { seconds: 900, units: 1, cards: 3 }, '2026-11-19': { seconds: 60, units: 0, cards: 0 } } }),
      emptyStore({ days: { '2026-11-20': { seconds: 300, units: 2, cards: 0, drills: 1 } } }),
    );
    expect(out.days['2026-11-20']).toEqual({ seconds: 900, units: 2, cards: 3, drills: 1 });
    expect(out.days['2026-11-19'].seconds).toBe(60);
  });

  it('drops duplicate words saved separately on each device', () => {
    const out = mergeStores(
      emptyStore({ words: [word('abate', { id: 'x1', addedAt: 1 }), word('vivid', { id: 'x2' })] }),
      emptyStore({ words: [word('Abate', { id: 'y1', addedAt: 2 })] }),
    );
    expect(out.words.map(w => w.word.toLowerCase()).sort()).toEqual(['abate', 'vivid']);
  });

  it('drops a draft once its attempt was submitted on either device', () => {
    const done = attempt({ finishedAt: T0, startedAt: T0 - 100 });
    const draft = (startedAt: number) => ({ answers: {}, seconds: 0, flagged: [], startedAt });
    const out = mergeStores(
      emptyStore({ attempts: [done], drafts: { 'c17t1:reading:123': draft(T0 - 100) } }),
      emptyStore({ drafts: { 'c17t1:listening:12': draft(T0 + 5) } }),
    );
    expect(Object.keys(out.drafts)).toEqual(['c17t1:listening:12']);
  });

  it('rebuilds the mistake log from all attempts, keeping the reasons', () => {
    const k = mistakeKey('c17t1', 'reading', 5);
    const wrongHere = attempt({ finishedAt: T0, wrong: [5] });
    const redoThere = attempt({ finishedAt: T0 + DAY, focus: [5], from: 5, to: 5, units: [1] });
    const out = mergeStores(
      emptyStore({ attempts: [wrongHere], mistakes: { [k]: { step: 0, due: T0 + DAY, reason: 'locate' } } }),
      emptyStore({ attempts: [redoThere] }),
    );
    expect(out.mistakes[k]).toMatchObject({ step: 1, reason: 'locate' });
  });

  it('unions frozen days and keeps lessons done on either device', () => {
    const out = mergeStores(
      emptyStore({ frozenDays: ['2026-11-02'], lessons: { 'r-tfng': { done: true, checks: { 1: true } } } }),
      emptyStore({ frozenDays: ['2026-11-01', '2026-11-02'], lessons: { 'r-tfng': { checks: { 2: false } } } }),
    );
    expect(out.frozenDays).toEqual(['2026-11-01', '2026-11-02']);
    expect(out.lessons['r-tfng']).toEqual({ done: true, checks: { 1: true, 2: false } });
  });

  it('is stable: merging the same change again changes nothing', () => {
    const x = emptyStore({
      updatedAt: 5,
      attempts: [attempt({ finishedAt: T0, wrong: [3] })],
      days: { '2026-11-01': { seconds: 120, units: 3, cards: 0 } },
      words: [word('abate')],
    });
    const y = emptyStore({
      updatedAt: 9,
      attempts: [attempt({ finishedAt: T0 + DAY, skill: 'listening', units: [1, 2, 3, 4] })],
      days: { '2026-11-02': { seconds: 600, units: 4, cards: 12 } },
    });
    const once = mergeStores(x, y);
    expect(mergeStores(once, y)).toEqual(once);
    expect(mergeStores(x, once)).toEqual(once);
    expect(once.updatedAt).toBe(9);
  });
});
