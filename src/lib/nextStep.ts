// Sau khi có điểm Writing/Speaking: nên học bài nào và làm đề nào tiếp theo.
// Bài học chọn theo tiêu chí thấp nhất và lỗi lặp lại nhiều nhất; đề chọn cùng dạng để áp dụng ngay điều vừa sửa.
import { nextSpeakingTopic, nextWritingPrompt } from './progress';
import { findLesson, type LessonDef } from './skills';
import { SPEAKING_TOPICS } from './speakingTopics';
import type { SpeakingAttempt, SpeakingTopic, Store, WritingAttempt, WritingPrompt } from './types';
import { WRITING_PROMPTS } from './writingPrompts';

/** Nhãn lỗi là chữ tự do do Gemini đặt ("Missing article", "Dropped final -s"…). Xét lần lượt, khớp dòng nào trước thì lấy. */
const PATTERN_LESSONS: [RegExp, string][] = [
  [/final|ending sound|stress|intonation|pronunciation|chunking|linking sound|vowel|consonant/i, 's-pronunciation'],
  [/\barticle/i, 'g-articles'],
  [/passive/i, 'g-passive'],
  [/conditional|hypothetical/i, 'g-conditionals'],
  [/relative clause/i, 'g-relative-clauses'],
  [/comparative|superlative|comparison/i, 'g-comparisons'],
  [/agreement|plural|singular|countable|noun number/i, 'g-agreement'],
  [/tense|verb form|perfect/i, 'g-tenses'],
  [/run-?on|fragment|sentence structure|sentence variety|word order|complex sentence/i, 'g-sentence-types'],
  [/link|connect|cohesi|conjunction|punctuation|\bcomma\b|transition/i, 'g-linking'],
  [/overview|key feature/i, 'w-task1-overview'],
  [/thesis|\bposition\b|off-topic|task response/i, 'w-task2-question'],
  [/development|support|example|argument/i, 'w-task2-peel'],
];

export function lessonForPattern(label?: string): string | undefined {
  return label ? PATTERN_LESSONS.find(([re]) => re.test(label))?.[1] : undefined;
}

interface Fix {
  criterion: string;
  errorPattern?: string;
}
export interface LessonPick {
  lesson: LessonDef;
  reason: string;
  /** Đã học rồi: gợi ý xem lại. */
  again: boolean;
}

/** Tiêu chí thấp nhất; bằng điểm thì lấy tiêu chí đứng trước trong `order`. */
function weakest<K extends string>(scores: Record<K, number>, order: K[]): K {
  return order.reduce((low, k) => (scores[k] < scores[low] ? k : low));
}

function pickLesson(s: Store, fixes: Fix[], criterion: string, label: string, score: number, fallback: string[]): LessonPick | null {
  const count = (list: Fix[]) => {
    const n = new Map<string, number>();
    for (const f of list) {
      const slug = lessonForPattern(f.errorPattern);
      if (slug) n.set(slug, (n.get(slug) ?? 0) + 1);
    }
    return n;
  };
  const inWeak = count(fixes.filter(f => f.criterion === criterion));
  const anywhere = count(fixes);
  const byCount = (m: Map<string, number>, min: number) => [...m].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1]).map(([slug]) => slug);
  // Lỗi trong tiêu chí thấp nhất → bài chung của tiêu chí đó → lỗi lặp lại (từ 2 lần) ở tiêu chí khác
  const order = [...new Set([...byCount(inWeak, 1), ...fallback, ...byCount(anywhere, 2)])];
  const slug = order.find(x => !s.lessons[x]?.done) ?? order[0];
  const lesson = slug ? findLesson(slug) : undefined;
  if (!lesson) return null;
  const low = `${label} was your lowest score (${score.toFixed(1)})`;
  const n = inWeak.get(slug) ?? 0;
  const other = anywhere.get(slug) ?? 0;
  const reason =
    n > 0
      ? `${low}, and ${n === 1 ? 'one of your fixes is' : `${n} of your fixes are`} about this.`
      : fallback.includes(slug)
        ? `${low}.`
        : `${other} of your fixes are about this.`;
  return { lesson, reason, again: !!s.lessons[slug]?.done };
}

const WRITING_ORDER = ['task', 'cc', 'gra', 'lr'] as const;
const SPEAKING_ORDER = ['fc', 'gra', 'p', 'lr'] as const;

export function writingLesson(s: Store, attempt: WritingAttempt, prompt: WritingPrompt): LessonPick | null {
  const fb = attempt.feedback;
  if (!fb) return null;
  const c = weakest(fb.scores, [...WRITING_ORDER]);
  const t1 = prompt.task === 'task1';
  const label = { task: t1 ? 'Task Achievement' : 'Task Response', cc: 'Coherence', lr: 'Vocabulary', gra: 'Grammar' }[c];
  const task1 =
    prompt.category === 'map' || prompt.category === 'process'
      ? ['w-task1-map-process', 'w-task1-overview']
      : prompt.category === 'line'
        ? ['w-task1-overview', 'g-comparisons']
        : ['w-task1-overview', 'w-task1-comparison'];
  const fallback = {
    task: t1 ? task1 : ['w-task2-question', 'w-task2-peel'],
    cc: t1 ? ['g-linking'] : ['w-task2-peel', 'g-linking'],
    lr: ['w-scoring'],
    gra: ['g-sentence-types', 'g-relative-clauses'],
  }[c];
  return pickLesson(s, fb.sentenceFixes, c, label, fb.scores[c], fallback);
}

export function speakingLesson(s: Store, attempt: SpeakingAttempt): LessonPick | null {
  const fb = attempt.feedback;
  if (!fb) return null;
  const c = weakest(fb.scores, [...SPEAKING_ORDER]);
  const label = { fc: 'Fluency', lr: 'Vocabulary', gra: 'Grammar', p: 'Pronunciation' }[c];
  const byPart = { part1: ['s-part1-expand'], part2: ['s-part2-cuecard'], part3: ['s-part3-reasoning'], full: ['s-part2-cuecard', 's-part3-reasoning', 's-part1-expand'] };
  const fallback = { fc: byPart[attempt.mode], lr: ['w-scoring'], gra: ['g-sentence-types', 'g-tenses'], p: ['s-pronunciation'] }[c];
  return pickLesson(s, fb.utteranceFixes, c, label, fb.scores[c], fallback);
}

/** Đề kế tiếp: cùng dạng mà chưa viết; hết thì theo gợi ý chung. null = không có gì khác để gợi ý. */
export function followUpPrompt(s: Store, current: WritingPrompt): { prompt: WritingPrompt; reason: string } | null {
  const done = new Set((s.writingAttempts ?? []).map(a => a.promptId));
  const same = WRITING_PROMPTS.find(p => p.id !== current.id && p.task === current.task && p.category === current.category && !done.has(p.id));
  if (same) return { prompt: same, reason: 'Same question type, new topic' };
  const next = nextWritingPrompt(s);
  return next.prompt.id === current.id ? null : next;
}

/** Chủ đề kế tiếp: thẻ Part 2 cùng loại (nếu buổi vừa rồi có Part 2), rồi tới gợi ý chung. */
export function followUpTopic(s: Store, current: SpeakingTopic, attempt: SpeakingAttempt): { topic: SpeakingTopic; reason: string } | null {
  const done = new Set((s.speakingAttempts ?? []).map(a => a.topicId));
  if (attempt.parts.includes(2)) {
    const same = SPEAKING_TOPICS.find(t => t.id !== current.id && t.cueType === current.cueType && !done.has(t.id));
    if (same) return { topic: same, reason: 'Same kind of cue card, new topic' };
  }
  const next = nextSpeakingTopic(s);
  return next.topic.id === current.id ? null : next;
}
