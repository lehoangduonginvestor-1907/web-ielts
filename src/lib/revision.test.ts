import { describe, expect, it } from 'vitest';
import { diffWords, fixStatus, locateInText, pickFocusFixes, versionOf } from './revision';
import type { WritingAttempt, WritingFeedback, WritingSentenceFix } from './types';

const fix = (original: string, improved: string, criterion: WritingSentenceFix['criterion'] = 'gra', errorPattern?: string): WritingSentenceFix => ({
  original,
  improved,
  criterion,
  reasonVi: '',
  errorPattern,
});

const fb = (fixes: WritingSentenceFix[], scores: Partial<WritingFeedback['scores']> = {}): WritingFeedback => ({
  scores: { task: 7, cc: 7, lr: 7, gra: 7, overall: 7, ...scores },
  summaryVi: '',
  strengthsVi: [],
  prioritiesVi: [],
  criteriaNotesVi: { task: '', cc: '', lr: '', gra: '' },
  sentenceFixes: fixes,
  upgradedParagraphs: [],
  suggestedVocab: [],
});

describe('fixStatus', () => {
  const f = fix('External rewards is important.', 'External rewards are important.');
  it('sees the original sentence still in the new draft, ignoring case and spacing', () => {
    expect(fixStatus(f, 'Intro.  external   rewards is important. More.')).toBe('still');
  });
  it('detects the suggested sentence being used', () => {
    expect(fixStatus(f, 'Intro. External rewards are important. More.')).toBe('applied');
  });
  it('counts the suggestion as applied even when it contains the original sentence', () => {
    const g = fix('Many people drive.', 'However, many people drive, which worsens congestion.');
    expect(fixStatus({ ...g, original: 'many people drive' }, 'However, many people drive, which worsens congestion.')).toBe('applied');
  });
  it('treats a different rewrite as changed', () => {
    expect(fixStatus(f, 'Intro. Rewards from outside matter a great deal.')).toBe('changed');
  });
});

describe('pickFocusFixes', () => {
  const text = 'A is bad. B is bad. C is bad. D is bad.';
  it('prefers the weakest criterion and repeated error patterns, one per pattern', () => {
    const r = pickFocusFixes(
      fb([fix('A is bad.', 'A.', 'lr'), fix('B is bad.', 'B.', 'gra', 'agreement'), fix('C is bad.', 'C.', 'gra', 'agreement'), fix('D is bad.', 'D.', 'cc')], { gra: 6, lr: 7, cc: 7 }),
      text,
    );
    expect(r).toEqual([1, 0]);
  });
  it('skips sentences that cannot be found in the essay', () => {
    expect(pickFocusFixes(fb([fix('Not here.', 'x', 'gra'), fix('D is bad.', 'D.', 'cc')], { gra: 5 }), text)).toEqual([1]);
  });
});

describe('locateInText', () => {
  it('finds a sentence despite curly quotes, dashes, case and line breaks, returning raw offsets', () => {
    const text = 'Intro.\n\nPeople  don’t\nwork — they rest.';
    const r = locateInText(text, "people don't work - they rest.")!;
    expect(text.slice(r.start, r.end)).toBe('People  don’t\nwork — they rest.');
  });
  it('returns null when absent', () => {
    expect(locateInText('abc', 'xyz')).toBeNull();
  });
});

describe('diffWords', () => {
  it('keeps unchanged head and tail and reconstructs both texts', () => {
    const before = 'One two three. Four five six.';
    const after = 'One two 3. Four five six.';
    const d = diffWords(before, after);
    expect(d[0]).toEqual({ kind: 'same', text: 'One two ' });
    expect(d.filter(s => s.kind !== 'add').map(s => s.text).join('')).toBe(before);
    expect(d.filter(s => s.kind !== 'del').map(s => s.text).join('')).toBe(after);
  });

  it('marks added and removed words and keeps the rest', () => {
    const d = diffWords('rewards is important', 'rewards are very important');
    expect(d.filter(s => s.kind === 'del').map(s => s.text.trim())).toEqual(['is']);
    expect(d.filter(s => s.kind === 'add').map(s => s.text).join('')).toContain('are');
    expect(d.filter(s => s.kind !== 'del').map(s => s.text).join('')).toBe('rewards are very important');
    expect(d.filter(s => s.kind !== 'add').map(s => s.text).join('')).toBe('rewards is important');
  });
});

describe('versionOf', () => {
  const w = (id: string, revisionOf?: string) => ({ id, revisionOf }) as WritingAttempt;
  it('counts the revision chain and survives a missing parent or a loop', () => {
    const list = [w('a'), w('b', 'a'), w('c', 'b')];
    expect(versionOf(list[0], list)).toBe(1);
    expect(versionOf(list[2], list)).toBe(3);
    expect(versionOf(w('x', 'gone'), list)).toBe(2);
    const loop = [w('p', 'q'), w('q', 'p')];
    expect(versionOf(loop[0], loop)).toBeLessThanOrEqual(3);
  });
});
