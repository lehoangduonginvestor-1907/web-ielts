import { describe, expect, it } from 'vitest';
import { emptyStore } from '@/test/factories';
import { followUpPrompt, followUpTopic, lessonForPattern, speakingLesson, writingLesson } from './nextStep';
import { LESSONS } from './skills';
import { findSpeakingTopic, SPEAKING_TOPICS } from './speakingTopics';
import type { SpeakingAttempt, WritingAttempt } from './types';
import { findWritingPrompt, WRITING_PROMPTS } from './writingPrompts';

type WScores = { task: number; cc: number; lr: number; gra: number };
const essay = (promptId: string, scores?: WScores, fixes: [string, string?][] = []) =>
  ({
    id: `w-${promptId}`,
    promptId,
    task: findWritingPrompt(promptId)!.task,
    finishedAt: 1,
    ...(scores ? { feedback: { scores: { ...scores, overall: 6 }, sentenceFixes: fixes.map(([criterion, errorPattern]) => ({ criterion, errorPattern })) } } : {}),
  }) as unknown as WritingAttempt;
const talk = (topicId: string, mode: SpeakingAttempt['mode'], scores: { fc: number; lr: number; gra: number; p: number }, fixes: [string, string?][] = []) =>
  ({
    id: `s-${topicId}`,
    topicId,
    mode,
    parts: mode === 'full' ? [1, 2, 3] : [Number(mode.at(-1))],
    finishedAt: 1,
    feedback: { scores: { ...scores, overall: 6 }, utteranceFixes: fixes.map(([criterion, errorPattern]) => ({ criterion, errorPattern })) },
  }) as unknown as SpeakingAttempt;
const line = findWritingPrompt('w-line-01')!;
const map = findWritingPrompt('w-map-01')!;
const opinion = findWritingPrompt('w-opinion-01')!;

describe('lessonForPattern', () => {
  it.each([
    ['Articles', 'g-articles'],
    ['Missing article', 'g-articles'],
    ['Past tense error', 'g-tenses'],
    ['Subject–verb agreement', 'g-agreement'],
    ['Dropped final -s', 's-pronunciation'],
    ['Word stress', 's-pronunciation'],
    ['Comma splice', 'g-linking'],
    ['Word order', 'g-sentence-types'],
    ['Prepositions', undefined],
    [undefined, undefined],
  ])('%s → %s', (label, slug) => expect(lessonForPattern(label)).toBe(slug));

  it('only points to lessons that exist', () => {
    const slugs = new Set(LESSONS.map(l => l.slug));
    for (const label of ['stress', 'article', 'passive', 'conditional', 'relative clause', 'comparison', 'plural', 'tense', 'fragment', 'linker', 'overview', 'thesis', 'example']) {
      expect(slugs.has(lessonForPattern(label)!), label).toBe(true);
    }
  });
});

describe('writingLesson', () => {
  it('uses the error that comes up most in the weakest criterion', () => {
    const a = essay('w-line-01', { task: 6.5, cc: 6.5, lr: 6, gra: 5.5 }, [['gra', 'Verb tense'], ['gra', 'Articles'], ['gra', 'Articles'], ['lr', 'Repetition']]);
    const r = writingLesson(emptyStore(), a, line)!;
    expect(r.lesson.slug).toBe('g-articles');
    expect(r.reason).toBe('Grammar was your lowest score (5.5), and 2 of your fixes are about this.');
  });
  it('falls back to the lesson for the criterion and the question type', () => {
    const low = { task: 5, cc: 6, lr: 6, gra: 6 };
    expect(writingLesson(emptyStore(), essay('w-line-01', low), line)!.lesson.slug).toBe('w-task1-overview');
    expect(writingLesson(emptyStore(), essay('w-map-01', low), map)!.lesson.slug).toBe('w-task1-map-process');
    expect(writingLesson(emptyStore(), essay('w-opinion-01', low), opinion)!.lesson.slug).toBe('w-task2-question');
  });
  it('skips finished lessons while another one fits, otherwise suggests a second look', () => {
    const a = essay('w-opinion-01', { task: 5, cc: 6, lr: 6, gra: 6 });
    const one = emptyStore({ lessons: { 'w-task2-question': { done: true } } });
    expect(writingLesson(one, a, opinion)).toMatchObject({ lesson: { slug: 'w-task2-peel' }, again: false });
    const both = emptyStore({ lessons: { 'w-task2-question': { done: true }, 'w-task2-peel': { done: true } } });
    expect(writingLesson(both, a, opinion)).toMatchObject({ lesson: { slug: 'w-task2-question' }, again: true });
  });
  it('gives nothing before the essay is graded', () => {
    expect(writingLesson(emptyStore(), essay('w-line-01'), line)).toBeNull();
  });
});

describe('speakingLesson', () => {
  it('matches the part that was practised when fluency is weakest', () => {
    const low = { fc: 5, lr: 6, gra: 6, p: 6 };
    expect(speakingLesson(emptyStore(), talk('s-food', 'part1', low))!.lesson.slug).toBe('s-part1-expand');
    expect(speakingLesson(emptyStore(), talk('s-food', 'part3', low))!.lesson.slug).toBe('s-part3-reasoning');
  });
  it('sends pronunciation problems to the pronunciation lesson', () => {
    expect(speakingLesson(emptyStore(), talk('s-food', 'full', { fc: 6, lr: 6, gra: 6, p: 5 }))!.lesson.slug).toBe('s-pronunciation');
  });
});

describe('follow-up practice', () => {
  it('suggests an unseen prompt of the same type, then any other prompt', () => {
    const s = emptyStore({ writingAttempts: [essay('w-opinion-01')] });
    expect(followUpPrompt(s, opinion)?.prompt.id).toBe('w-opinion-02');
    const t = emptyStore({ writingAttempts: [essay('w-opinion-01'), essay('w-opinion-02')] });
    const next = followUpPrompt(t, opinion)!;
    expect(next.prompt.category).not.toBe('opinion');
  });
  it('never suggests the prompt just written', () => {
    const all = emptyStore({ writingAttempts: WRITING_PROMPTS.map(p => essay(p.id)) });
    for (const p of WRITING_PROMPTS) expect(followUpPrompt(all, p)?.prompt.id).not.toBe(p.id);
  });
  it('suggests a cue card of the same kind after Part 2, but not after Part 1', () => {
    const scores = { fc: 6, lr: 6, gra: 6, p: 6 };
    const friend = findSpeakingTopic('s-friends')!;
    const p2 = talk('s-friends', 'part2', scores);
    expect(followUpTopic(emptyStore({ speakingAttempts: [p2] }), friend, p2)?.topic.cueType).toBe('person');
    const p1 = talk('s-friends', 'part1', scores);
    expect(followUpTopic(emptyStore({ speakingAttempts: [p1] }), friend, p1)?.topic.id).toBe(SPEAKING_TOPICS[0].id);
  });
});
