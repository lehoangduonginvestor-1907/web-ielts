import { describe, expect, it } from 'vitest';
import { compareDictation } from './dictation';

const kinds = (t: string, u: string) => compareDictation(t, u).ops.map(o => o.kind);

describe('compareDictation', () => {
  it('matches ignoring case, punctuation and curly apostrophes', () => {
    const r = compareDictation("It's starting in the afternoon.", 'it’s Starting in the afternoon');
    expect(r.ok).toBe(5);
    expect(r.wrong + r.missing + r.extra).toBe(0);
    expect(r.total).toBe(5);
  });

  it('marks a misheard word as wrong and keeps what was typed', () => {
    const r = compareDictation('volunteers should arrive in the morning', 'volunteers should arrive in the evening');
    expect(r.wrong).toBe(1);
    expect(r.ops[5]).toEqual({ kind: 'wrong', word: 'morning', typed: 'evening' });
  });

  it('separates missing words from extra words', () => {
    expect(kinds('the festival starts at two', 'the festival at two')).toEqual(['ok', 'ok', 'missing', 'ok', 'ok']);
    expect(kinds('the festival starts at two', 'the big festival starts at two')).toEqual(['ok', 'extra', 'ok', 'ok', 'ok', 'ok']);
  });

  it('ignores stand-alone punctuation in the transcript', () => {
    const r = compareDictation('well – maybe not', 'well maybe not');
    expect(r.total).toBe(3);
    expect(r.ok).toBe(3);
  });

  it('keeps a correct word instead of turning a shifted line into two wrong words', () => {
    expect(kinds('on Monday', 'Monday morning')).toEqual(['missing', 'ok', 'extra']);
    expect(kinds('Monday morning', 'on Monday')).toEqual(['extra', 'ok', 'missing']);
  });

  it('splits words joined by dashes or slashes', () => {
    expect(compareDictation('yes—actually it was 10–12', 'yes actually it was 10 12').ok).toBe(6);
  });

  it('handles an empty attempt as all missing', () => {
    const r = compareDictation('one two three', '');
    expect(r.missing).toBe(3);
    expect(r.ok).toBe(0);
  });
});
