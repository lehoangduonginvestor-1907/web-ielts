import { describe, expect, it } from 'vitest';
import { examinerPrompt, goAwayMs, longTurnOver, openingCue, resumeCue, transcriptRecap } from './examiner';
import { SPEAKING_TOPICS } from './speakingTopics';
import type { SpeakingTurn } from './types';

const topic = SPEAKING_TOPICS[0];
const say = (role: SpeakingTurn['role'], text: string, at = 0, part: SpeakingTurn['part'] = 1): SpeakingTurn => ({ role, text, part, at });

describe('examinerPrompt', () => {
  it('starts a fresh test without any recap', () => {
    const p = examinerPrompt(topic, 'part1');
    expect(p).toContain(topic.part1.questions[0]);
    expect(p).toContain('Parts to conduct in order: Part 1)');
    expect(p).not.toContain('ALREADY IN PROGRESS');
  });

  it('tells a rejoined examiner the stage and what was already said', () => {
    const p = examinerPrompt(topic, 'full', { stage: 'part3', turns: [say('examiner', 'Why do people move?'), say('candidate', 'For work.')] });
    expect(p).toContain('ALREADY IN PROGRESS');
    expect(p).toContain('Current stage: Part 3');
    expect(p).toContain('Examiner (Part 1): Why do people move?');
    expect(p).toContain('Candidate (Part 1): For work.');
  });

  it('keeps the recap short: recent turns only, long answers trimmed', () => {
    const turns = Array.from({ length: 60 }, (_, i) => say('candidate', i === 59 ? 'x'.repeat(2000) : `answer ${i}`));
    const recap = transcriptRecap(turns);
    expect(recap.split('\n')).toHaveLength(40);
    expect(recap).not.toContain('answer 19\n');
    expect(recap).toContain('answer 20');
    expect(recap.length).toBeLessThan(2500);
  });
});

describe('resumeCue', () => {
  const base = { stage: 'part1' as const, examinerCut: false, candidateTalking: false, mode: 'full' as const };
  const asked = [say('examiner', 'Do you like history?')];
  const answered = [...asked, say('candidate', 'Yes, I do.')];

  it('stays silent while the candidate still has a question to answer or is answering', () => {
    expect(resumeCue({ ...base, turns: asked })).toBeNull();
    expect(resumeCue({ ...base, turns: answered, candidateTalking: true })).toBeNull();
  });

  it('asks the examiner to carry on when the line dropped after an answer', () => {
    expect(resumeCue({ ...base, turns: answered })).toMatch(/continue/);
  });

  it('asks for the question again when the examiner was cut off', () => {
    expect(resumeCue({ ...base, turns: asked, examinerCut: true })).toMatch(/repeat/);
    expect(resumeCue({ ...base, stage: 'part2_prep', turns: asked, examinerCut: true })).toMatch(/cue card/);
  });

  it('never breaks the preparation minute or a finished test', () => {
    expect(resumeCue({ ...base, stage: 'part2_prep', turns: answered })).toBeNull();
    expect(resumeCue({ ...base, stage: 'finished', turns: answered })).toBeNull();
  });

  it('opens the test normally when nothing has been said yet', () => {
    expect(resumeCue({ ...base, turns: [] })).toBe(openingCue('full'));
  });
});

describe('longTurnOver', () => {
  it('ignores the "please start" line and waits for the examiner to reply after the talk', () => {
    const start = [say('candidate', 'before', 50, 2), say('examiner', 'Please start speaking.', 110, 2)];
    expect(longTurnOver(start, 100)).toBe(false);
    const talking = [...start, say('candidate', 'I would like to talk about…', 160, 2)];
    expect(longTurnOver(talking, 100)).toBe(false);
    expect(longTurnOver([...talking, say('examiner', 'Thank you. Would you go back?', 200, 2)], 100)).toBe(true);
  });
});

describe('goAwayMs', () => {
  it('reads the time left, or 0 when it is missing', () => {
    expect(goAwayMs('50s')).toBe(50_000);
    expect(goAwayMs('9.5s')).toBe(9500);
    expect(goAwayMs(undefined)).toBe(0);
    expect(goAwayMs('soon')).toBe(0);
  });
});
