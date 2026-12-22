import type { Skill, Store } from './types';
import { bandFor } from './band';
import { dayKey, dow } from './dates';
import { isActive, longestStreak } from './store';
import { countsForBand } from './progress';
import { isRevision } from './revision';

// Tổng kết năm học ("Wrapped"): chỉ dùng số liệu có thật trong dữ liệu học. Mục nào chưa đủ dữ liệu thì để null/0
// và giao diện bỏ qua trang đó, không suy diễn.

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';

export interface TypeScore {
  skill: Skill;
  type: string;
  ok: number;
  all: number;
}

export interface BandBest {
  skill: 'Listening' | 'Reading' | 'Writing' | 'Speaking';
  first: number;
  best: number;
  count: number;
}

export interface Wrapped {
  year: number;
  firstDay: string | null; // ngày học đầu tiên trong năm
  activeDays: number;
  minutes: number;
  longestDay: { day: string; minutes: number } | null;
  streak: number; // chuỗi dài nhất trong năm
  savedDays: number; // số ngày được vé nghỉ giữ chuỗi
  sessions: { listening: number; reading: number; writing: number; speaking: number };
  questions: number; // số câu Reading/Listening đã trả lời (bỏ câu để trống)
  correct: number;
  essayWords: number;
  words: number; // từ đã lưu trong năm
  cards: number; // lượt ôn thẻ
  lessons: number;
  cleared: number; // lỗi đã xoá khỏi Sổ lỗi (không lưu ngày xoá nên tính tới hiện tại)
  weekday: number | null; // thứ học nhiều phút nhất (0 = Chủ nhật)
  dayPart: DayPart | null; // buổi chiếm quá nửa số lần nộp bài
  bands: BandBest[];
  strongest: TypeScore | null;
  nextUp: TypeScore | null; // dạng nên tập trung tiếp
  empty: boolean;
}

const MIN_QUESTIONS = 5; // cùng ngưỡng với mục điểm yếu ở trang Today
const MIN_SESSIONS = 3; // ít hơn thì chưa gọi là thói quen

function partOf(at: number): DayPart {
  const h = new Date(at).getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 18) return 'afternoon';
  if (h >= 18 && h < 23) return 'evening';
  return 'night';
}

/** Khoá có giá trị lớn nhất; null khi trống. Bằng nhau thì lấy khoá gặp trước. */
function top<K>(m: Map<K, number>): K | null {
  let best: K | null = null;
  let max = 0;
  for (const [k, v] of m) {
    if (v > max) {
      best = k;
      max = v;
    }
  }
  return best;
}

const bump = <K>(m: Map<K, number>, k: K, by = 1) => void m.set(k, (m.get(k) ?? 0) + by);

export function computeWrapped(s: Store, year: number): Wrapped {
  const inYear = (key: string) => key.startsWith(`${year}-`);
  const atYear = (t: number) => inYear(dayKey(t));

  const days = Object.fromEntries(Object.entries(s.days).filter(([k]) => inYear(k)));
  const active = Object.keys(days).filter(k => isActive(days[k])).sort();
  const frozenDays = s.frozenDays.filter(inYear);

  let seconds = 0;
  let cards = 0;
  let lessons = 0;
  let longestDay: Wrapped['longestDay'] = null;
  const byWeekday = new Map<number, number>();
  for (const [k, d] of Object.entries(days)) {
    seconds += d.seconds;
    cards += d.cards;
    lessons += d.lessons ?? 0;
    const minutes = Math.round(d.seconds / 60);
    if (minutes > (longestDay?.minutes ?? 0)) longestDay = { day: k, minutes };
    bump(byWeekday, dow(k), d.seconds);
  }

  // Bài bỏ dở không tính; làm lại câu sai và luyện theo dạng vẫn là công sức nên tính vào số câu
  const attempts = s.attempts.filter(a => atYear(a.finishedAt) && !a.incomplete);
  const writing = (s.writingAttempts ?? []).filter(a => atYear(a.finishedAt));
  const speaking = (s.speakingAttempts ?? []).filter(a => atYear(a.finishedAt));

  let questions = 0;
  let correct = 0;
  const types = new Map<string, TypeScore>();
  for (const a of attempts) {
    const blank = new Set(a.blank ?? []);
    for (const [n, ok] of Object.entries(a.results)) {
      if (!blank.has(Number(n))) questions++;
      if (ok) correct++;
      // Độ chính xác theo dạng: như trang Today, không tính làm lại câu sai (đã biết đáp án)
      if (a.focus?.length && !a.drill) continue;
      const type = a.types[Number(n)] ?? 'Other';
      const key = `${a.skill}:${type}`;
      const t = types.get(key) ?? { skill: a.skill, type, ok: 0, all: 0 };
      t.all++;
      if (ok) t.ok++;
      types.set(key, t);
    }
  }
  const ranked = [...types.values()].filter(t => t.all >= MIN_QUESTIONS).sort((a, b) => b.ok / b.all - a.ok / a.all);
  const strongest = ranked[0]?.ok ? ranked[0] : null;
  const last = ranked[ranked.length - 1];
  // Chỉ nêu dạng cần tập trung khi nó thật sự thấp hơn dạng mạnh nhất
  const nextUp = strongest && last.ok / last.all < strongest.ok / strongest.all ? last : null;

  const finished = [...attempts, ...writing, ...speaking].map(a => a.finishedAt);
  const byPart = new Map<DayPart, number>();
  for (const t of finished) bump(byPart, partOf(t));
  const usual = top(byPart);
  const habit = !!usual && finished.length >= MIN_SESSIONS && byPart.get(usual)! * 2 > finished.length;

  const bands: BandBest[] = [];
  const addBand = (skill: BandBest['skill'], list: number[]) => {
    if (list.length) bands.push({ skill, first: list[0], best: Math.max(...list), count: list.length });
  };
  for (const skill of ['listening', 'reading'] as const) {
    addBand(
      skill === 'listening' ? 'Listening' : 'Reading',
      attempts.filter(a => a.skill === skill && countsForBand(s, a)).map(a => bandFor(skill, a.score)),
    );
  }
  const overall = (list: { feedback?: { scores: { overall: number } } }[]) =>
    list.map(a => a.feedback?.scores.overall).filter((b): b is number => b !== undefined);
  addBand('Writing', overall(writing.filter(a => !isRevision(a))));
  addBand('Speaking', overall(speaking));

  const minutes = Math.round(seconds / 60);
  const words = s.words.filter(w => atYear(w.addedAt)).length;

  return {
    year,
    firstDay: active[0] ?? null,
    activeDays: active.length,
    minutes,
    longestDay,
    streak: longestStreak({ ...s, days, frozenDays }),
    savedDays: frozenDays.length,
    sessions: {
      listening: attempts.filter(a => a.skill === 'listening').length,
      reading: attempts.filter(a => a.skill === 'reading').length,
      writing: writing.length,
      speaking: speaking.length,
    },
    questions,
    correct,
    essayWords: writing.reduce((n, a) => n + a.wordCount, 0),
    words,
    cards,
    lessons,
    cleared:
      Object.values(s.mistakes).filter(m => m.resolved).length + (s.grammarMistakes ?? []).filter(m => m.resolved).length,
    weekday: active.length >= MIN_SESSIONS ? top(byWeekday) : null,
    dayPart: habit ? usual : null,
    bands,
    strongest,
    nextUp,
    empty: !active.length && !finished.length && !minutes && !words,
  };
}
