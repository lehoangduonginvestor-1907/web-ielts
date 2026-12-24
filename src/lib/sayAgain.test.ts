// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clipRange, fixKey, parseTs, pickFocusUtterances, resaidCount } from './sayAgain';
import { micErrorMessage } from './micRecorder';
import { mergeStores } from './merge';
import { emptyStore } from '@/test/factories';
import type { SpeakingAttempt, SpeakingFeedback, SpeakingSentenceFix, Store } from './types';

const fix = (original: string, improved: string, criterion: SpeakingSentenceFix['criterion'] = 'gra', errorPattern?: string): SpeakingSentenceFix => ({
  original,
  improved,
  criterion,
  reasonVi: '',
  errorPattern,
});

const A = fix('I go there last year.', 'I went there last year.', 'gra', 'Past tense');
const B = fix('He go there too.', 'He went there too.', 'gra', 'Past tense');
const C = fix('It is very good.', 'It is really rewarding.', 'lr', 'Word choice');
const D = fix('I tink so.', 'I think so.', 'p', 'th sound');

const fb = (fixes: SpeakingSentenceFix[], scores: Partial<SpeakingFeedback['scores']> = {}): SpeakingFeedback => ({
  scores: { fc: 6, lr: 6, gra: 6, p: 6, overall: 6, ...scores },
  summaryVi: '',
  strengthsVi: [],
  prioritiesVi: [],
  criteriaNotesVi: { fc: '', lr: '', gra: '', p: '' },
  utteranceFixes: fixes,
  pronunciationTipsVi: [],
  suggestedVocab: [],
});

const talk = (patch: Partial<SpeakingAttempt> = {}): SpeakingAttempt => ({
  id: 's1',
  topicId: 't',
  mode: 'part1',
  parts: [1],
  startedAt: 0,
  finishedAt: 1000,
  seconds: 120,
  transcript: [],
  feedback: fb([A, B, C]),
  ...patch,
});

describe('fixKey', () => {
  it('stays the same for the same sentence and differs between sentences', () => {
    expect(fixKey(A)).toBe(fixKey({ original: ' i go  there LAST year.', improved: 'I went there last year.' }));
    expect(new Set([A, B, C, D].map(fixKey)).size).toBe(4);
  });
});

describe('pickFocusUtterances', () => {
  it('puts the weakest criterion and repeated patterns first, one per pattern', () => {
    expect(pickFocusUtterances(fb([C, A, B, D], { gra: 5 }))).toEqual([1, 0]);
    expect(pickFocusUtterances(fb([C, A, D], { p: 4 }))).toEqual([2, 0]);
  });
  it('handles short reports', () => {
    expect(pickFocusUtterances(fb([]))).toEqual([]);
    expect(pickFocusUtterances(fb([A, B]))).toEqual([0, 1]);
  });
});

describe('clip timing', () => {
  it('reads m:ss with or without brackets and rejects anything else', () => {
    expect(parseTs('1:05')).toBe(65);
    expect(parseTs('[0:34]')).toBe(34);
    expect(parseTs('0:34-0:41')).toBe(34);
    for (const bad of [undefined, '', 'n/a', '1:02:03', '0:75', '0:345']) expect(parseTs(bad)).toBeNull();
  });
  it('estimates the clip from the sentence length, within limits', () => {
    expect(clipRange({ at: '0:30', original: 'one two three four five six seven eight nine' })).toEqual({ from: 29, to: 37 });
    expect(clipRange({ at: '0:00', original: 'Yes.' })).toEqual({ from: 0, to: 4 });
    expect(clipRange({ at: '1:00', original: 'word '.repeat(90) })).toEqual({ from: 59, to: 85 });
  });
  it('has no clip when the timestamp is missing or past the end of the session', () => {
    expect(clipRange({ original: 'Hello there.' }, 120)).toBeNull();
    expect(clipRange({ at: '9:00', original: 'Hello there.' }, 120)).toBeNull();
  });
});

describe('resaidCount', () => {
  it('counts only sentences in the current report, so a regrade does not carry old marks over', () => {
    const resaid = { [fixKey(A)]: 5, [fixKey(D)]: 6 };
    expect(resaidCount(talk({ resaid }))).toEqual({ done: 1, total: 3 });
    expect(resaidCount(talk())).toEqual({ done: 0, total: 3 });
    expect(resaidCount(talk({ feedback: undefined, resaid }))).toEqual({ done: 0, total: 0 });
  });
});

describe('micErrorMessage', () => {
  it('tells a blocked microphone apart from a missing or busy one', () => {
    const msg = (name: string) => micErrorMessage(new DOMException('', name));
    expect(msg('NotAllowedError')).toContain('blocked');
    expect(msg('NotFoundError')).toContain('No microphone');
    expect(msg('NotReadableError')).toContain('busy');
    expect(msg('NotSupportedError')).toContain('https');
    expect(micErrorMessage('?')).toContain('try again');
  });
});

describe('mergeStores: sentences said again', () => {
  const store = (a: SpeakingAttempt) => emptyStore({ speakingAttempts: [a] });

  it('keeps the marks from both devices, newest time first, whichever side wins', () => {
    const x = store(talk({ resaid: { a: 10, b: 50 } }));
    const y = store(talk({ resaid: { b: 20, c: 30 } }));
    const want = { a: 10, b: 50, c: 30 };
    expect(mergeStores(x, y).speakingAttempts![0].resaid).toEqual(want);
    expect(mergeStores(y, x).speakingAttempts![0].resaid).toEqual(want);
  });

  it('keeps marks when only one device has them, and lets y win on everything else', () => {
    const x = store(talk({ resaid: { a: 10 }, notes: 'x' }));
    const y = store(talk({ notes: 'y' }));
    expect(mergeStores(x, y).speakingAttempts).toEqual([talk({ notes: 'y', resaid: { a: 10 } })]);
    expect(mergeStores(y, x).speakingAttempts![0].resaid).toEqual({ a: 10 });
  });

  it('adds no field to sessions nobody repeated, is stable, and does not change its inputs', () => {
    expect('resaid' in mergeStores(store(talk()), store(talk())).speakingAttempts![0]).toBe(false);
    const x = store(talk({ resaid: { a: 10 } }));
    const y = store(talk({ resaid: { b: 20 } }));
    const once = mergeStores(x, y);
    expect(mergeStores(once, y)).toEqual(once);
    expect(mergeStores(x, once)).toEqual(once);
    expect(x.speakingAttempts![0].resaid).toEqual({ a: 10 });
    expect(y.speakingAttempts![0].resaid).toEqual({ b: 20 });
  });
});

describe('markResaid', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });
  afterEach(() => vi.useRealTimers());

  async function loadStore(s: Store) {
    vi.resetModules();
    localStorage.clear();
    localStorage.setItem('ielts.v1', JSON.stringify(s));
    return import('./store');
  }

  it('marks a sentence, keeps earlier marks, saves only the time, and leaves study activity alone', async () => {
    const { markResaid, getStore } = await loadStore(emptyStore({ speakingAttempts: [talk({ resaid: { old: 1 } })] }));
    markResaid('s1', 'new');
    markResaid('s1', 'old', 0); // giờ máy lùi lại: không làm cũ đi
    expect(getStore().speakingAttempts![0].resaid).toEqual({ old: 1, new: 1_000_000 });
    expect(JSON.parse(localStorage.getItem('ielts.v1')!).speakingAttempts[0].resaid).toEqual({ old: 1, new: 1_000_000 });
    expect(getStore().days).toEqual({});
  });

  it('ignores a session that is not there', async () => {
    const { markResaid, getStore } = await loadStore(emptyStore());
    const before = getStore();
    markResaid('gone', 'k');
    expect(getStore()).toBe(before);
  });
});
