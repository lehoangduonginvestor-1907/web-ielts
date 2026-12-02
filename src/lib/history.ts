import type { Attempt, Skill, SpeakingAttempt, Store, WritingAttempt } from './types';
import { fmtBand } from './band';
import { versionOf } from './revision';

// Lịch sử làm bài: mọi lần nộp đều được giữ (không lần nào ghi đè lần trước).
// Các hàm dưới đây biến bài đã nộp thành từng dòng để xem lại, mới nhất lên đầu.

export interface HistoryItem {
  id: string;
  href: string;
  at: number; // lúc nộp
  title: string;
  score: string;
  tone: 'good' | 'mid' | 'bad' | 'none';
  tags: string[];
  seconds: number;
}

const toneOf = (pct: number): HistoryItem['tone'] => (pct >= 0.7 ? 'good' : pct >= 0.4 ? 'mid' : 'bad');
const bandTone = (b: number): HistoryItem['tone'] => (b >= 6.5 ? 'good' : b >= 5 ? 'mid' : 'bad');

/** Link mở lại đúng một lần làm Reading/Listening (kèm các câu đã làm lại / luyện theo dạng nếu có). */
export function attemptHref(a: Attempt): string {
  const q = new URLSearchParams({ p: a.units.join(',') });
  if (a.focus?.length) q.set('focus', a.focus.join(','));
  if (a.drill) q.set('drill', '1');
  q.set('attempt', a.id);
  return `/test/${a.testId}/${a.skill}?${q.toString().replace(/%2C/g, ',')}`;
}

/** Các lần làm của một đề Reading/Listening có đụng tới ít nhất một phần trong units. */
export function testHistory(s: Store, testId: string, skill: Skill, units: number[]): HistoryItem[] {
  const word = skill === 'reading' ? 'Passage' : 'Part';
  return s.attempts
    .filter(a => a.testId === testId && a.skill === skill && a.units.some(u => units.includes(u)))
    .sort((a, b) => b.finishedAt - a.finishedAt)
    .map(a => {
      const tags: string[] = [];
      if (a.drill) tags.push('Type drill');
      else if (a.focus?.length) tags.push('Mistake retry');
      else tags.push(a.mode === 'exam' ? 'Exam' : 'Practice');
      if (a.untimed) tags.push('No time limit');
      if (a.resumed) tags.push('Resumed');
      if (a.incomplete) tags.push('Incomplete');
      const title = a.units.length > 1 ? 'Full test' : `${word} ${a.units[0]}`;
      return {
        id: a.id,
        href: attemptHref(a),
        at: a.finishedAt,
        title: a.focus?.length && !a.drill ? `${title} · Q${a.focus.join(', ')}` : title,
        score: `${a.score}/${a.total}`,
        tone: a.total ? toneOf(a.score / a.total) : 'none',
        tags,
        seconds: a.seconds,
      };
    });
}

const WRITING_MODE: Record<WritingAttempt['mode'], string> = { step: 'Guided', full: 'Full essay', exam: 'Mock exam' };

export function writingHistory(s: Store, promptId: string): HistoryItem[] {
  return (s.writingAttempts ?? [])
    .filter(a => a.promptId === promptId)
    .sort((a, b) => b.finishedAt - a.finishedAt)
    .map(a => {
      const band = a.feedback?.scores.overall;
      return {
        id: a.id,
        href: `/writing/${a.promptId}?attempt=${a.id}`,
        at: a.finishedAt,
        title: `${a.wordCount} words`,
        score: band !== undefined ? fmtBand(band) : 'Ungraded',
        tone: band !== undefined ? bandTone(band) : 'none',
        tags: a.revisionOf
          ? [`Revision v${versionOf(a, s.writingAttempts ?? [])}`]
          : [WRITING_MODE[a.mode], ...(a.untimed ? ['No time limit'] : [])],
        seconds: a.seconds,
      };
    });
}

const SPEAKING_MODE: Record<SpeakingAttempt['mode'], string> = { part1: 'Part 1', part2: 'Part 2', part3: 'Part 3', full: 'Full 3 parts' };

export function speakingHistory(s: Store, topicId: string): HistoryItem[] {
  return (s.speakingAttempts ?? [])
    .filter(a => a.topicId === topicId)
    .sort((a, b) => b.finishedAt - a.finishedAt)
    .map(a => {
      const band = a.feedback?.scores.overall;
      return {
        id: a.id,
        href: `/speaking/${a.topicId}?attempt=${a.id}`,
        at: a.finishedAt,
        title: SPEAKING_MODE[a.mode],
        score: band !== undefined ? fmtBand(band) : 'Ungraded',
        tone: band !== undefined ? bandTone(band) : 'none',
        tags: a.hasRecording ? ['Recording'] : [],
        seconds: a.seconds,
      };
    });
}

/** "21/11/2026 · 20:05" theo giờ máy người học. */
export function fmtWhen(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => `${n}`.padStart(2, '0');
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} · ${p(d.getHours())}:${p(d.getMinutes())}`;
}
