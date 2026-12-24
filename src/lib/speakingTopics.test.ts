import { describe, expect, it } from 'vitest';
import { examinerPrompt } from './examiner';
import { CUE_LABELS, SPEAKING_TOPICS } from './speakingTopics';

describe('speaking topic bank', () => {
  it('has unique ids, titles and cue cards', () => {
    for (const key of [SPEAKING_TOPICS.map(t => t.id), SPEAKING_TOPICS.map(t => t.title), SPEAKING_TOPICS.map(t => t.part2.cueCardTitle)]) {
      expect(new Set(key).size).toBe(SPEAKING_TOPICS.length);
    }
  });

  it.each(SPEAKING_TOPICS.map(t => [t.id, t] as const))('%s has all three parts', (_id, t) => {
    expect(CUE_LABELS[t.cueType]).toBeTruthy();
    expect(t.part1.questions).toHaveLength(4);
    expect(t.part3.questions).toHaveLength(4);
    expect(t.part2.bullets).toHaveLength(4);
    expect(t.part2.bullets[3]).toMatch(/^and explain/);
    expect(t.part2.prepHintsVi.length).toBeGreaterThanOrEqual(2);
    expect(t.usefulVocab).toHaveLength(4);
    for (const q of [...t.part1.questions, ...t.part3.questions, t.part2.followUp]) expect(q).toMatch(/\?$/);
    expect(examinerPrompt(t, 'full')).toContain(t.part2.cueCardTitle);
  });
});
