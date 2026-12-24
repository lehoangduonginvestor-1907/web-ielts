// Tiến bộ thật để chúc mừng: band cao nhất mới, dạng câu làm tốt lên, cột mốc vừa đạt.
// Khác với chuỗi ngày (khen vì có mặt), phần này chỉ khen khi kết quả làm bài thật sự khá hơn.
import { bandFor } from './band';
import { computeMilestones } from './milestones';
import { countsForBand, RECENT_QUESTIONS as WINDOW, typeHistory } from './progress';
import { isRevision } from './revision';
import type { Skill, Store } from './types';

/** So 15 câu gần nhất với 15 câu ngay trước đó của cùng một dạng: tăng từ 20 điểm phần trăm. */
const MIN_GAIN = 0.2;

export interface TypeGain {
  skill: Skill;
  type: string;
  from: number; // %
  to: number; // %
}

export function typeGains(s: Store): TypeGain[] {
  const share = (list: boolean[]) => list.filter(Boolean).length / list.length;
  const out: TypeGain[] = [];
  for (const { skill, type, results } of typeHistory(s)) {
    if (results.length < WINDOW * 2) continue;
    const to = share(results.slice(-WINDOW));
    const from = share(results.slice(-WINDOW * 2, -WINDOW));
    if (to - from >= MIN_GAIN) out.push({ skill, type, from: Math.round(from * 100), to: Math.round(to * 100) });
  }
  return out.sort((a, b) => b.to - b.from - (a.to - a.from));
}

type BandSkill = 'Listening' | 'Reading' | 'Writing' | 'Speaking';

/** Band cao nhất từng đạt; cùng cách tính với phần band ước tính (thi thử đủ điều kiện, không tính bản sửa Writing). */
function bestBands(s: Store): Partial<Record<BandSkill, number>> {
  const mock = (skill: Skill) => s.attempts.filter(a => a.skill === skill && countsForBand(s, a)).map(a => bandFor(skill, a.score));
  const graded = (list: { feedback?: { scores: { overall: number } } }[]) => list.flatMap(a => (a.feedback ? [a.feedback.scores.overall] : []));
  const lists: Record<BandSkill, number[]> = {
    Listening: mock('listening'),
    Reading: mock('reading'),
    Writing: graded((s.writingAttempts ?? []).filter(a => !isRevision(a))),
    Speaking: graded(s.speakingAttempts ?? []),
  };
  return Object.fromEntries(Object.entries(lists).flatMap(([k, v]) => (v.length ? [[k, Math.max(...v)]] : [])));
}

export interface Win {
  title: string;
  detail: string;
}

// Hai cột mốc này trùng lúc với thông báo chuỗi ngày
const SHOWN_ELSEWHERE = new Set(['first_flame', 'habit_streak']);
const MAX_AT_ONCE = 2;
/** Một lần nộp bài thêm nhiều nhất 2 bài (thi Writing 60 phút). Hơn thế là vừa gộp dữ liệu từ máy khác. */
const MAX_NEW_WORK = 2;

const workCount = (s: Store) => s.attempts.length + (s.writingAttempts?.length ?? 0) + (s.speakingAttempts?.length ?? 0);

/** Tiến bộ vừa xuất hiện giữa hai lần lưu, quan trọng nhất đứng trước. */
export function newWins(prev: Store, next: Store): Win[] {
  const added = workCount(next) - workCount(prev);
  if (added < 0 || added > MAX_NEW_WORK) return [];
  const wins: Win[] = [];

  const before = bestBands(prev);
  for (const [skill, best] of Object.entries(bestBands(next)) as [BandSkill, number][]) {
    const old = before[skill];
    if (old !== undefined && best > old) wins.push({ title: `New best in ${skill}: Band ${best.toFixed(1)}`, detail: `Up from Band ${old.toFixed(1)}, your best until now.` });
  }

  const had = new Set(typeGains(prev).map(g => `${g.skill}:${g.type}`));
  for (const g of typeGains(next)) {
    if (!had.has(`${g.skill}:${g.type}`)) wins.push({ title: `${g.type}: ${g.from}% → ${g.to}%`, detail: `Your last ${WINDOW} questions of this type, compared with the ${WINDOW} before.` });
  }

  const tiers = new Map(computeMilestones(prev).map(m => [m.id, m.tier]));
  for (const m of computeMilestones(next)) {
    if (!SHOWN_ELSEWHERE.has(m.id) && m.tier > (tiers.get(m.id) ?? 0)) wins.push({ title: `Milestone: ${m.title}`, detail: `${m.current} ${m.unit}. See the rest in your Journal.` });
  }
  return wins.slice(0, MAX_AT_ONCE);
}
