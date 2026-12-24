// Kế hoạch trong ngày: vừa số phút mục tiêu, và nhẹ hẳn khi người học vừa quay lại sau vài ngày nghỉ.
// Chỉ dựa vào dữ liệu trước hôm nay (và việc đã xong hôm nay) nên kế hoạch không đổi giữa chừng trong ngày.
import { isActive } from './activity';
import { addDays, dayKey, daysBetween } from './dates';
import type { Store } from './types';

/** Lần học gần nhất cách đây từ chừng này ngày thì coi là vừa quay lại. */
export const COMEBACK_DAYS = 3;
const COMEBACK_GOAL = 10;
/** Hai ngày học kế tiếp sau ngày quay lại: 50% rồi 75% mục tiêu, sau đó về đủ. */
const RAMP = [0.5, 0.75];
const SHORT_MAX = 10;
const SHORT_MIN = 3;
const COMEBACK_SHORT = 5;
/** Mục tiêu từ mức này thì có thêm kỹ năng thứ hai. */
const TWO_SKILLS_FROM = 45;

export interface Pace {
  /** Hôm nay là ngày quay lại. */
  comeback: boolean;
  /** Đang tăng dần sau khi quay lại (hai ngày học kế tiếp). */
  easing: boolean;
  /** Số ngày kể từ lần học gần nhất trước hôm nay. */
  daysAway: number;
  /** Mục tiêu phút của riêng hôm nay. */
  goal: number;
}

export function paceOf(s: Store, today = dayKey()): Pace {
  const full = s.profile?.goalMinutes ?? 30;
  const days = Object.keys(s.days)
    .filter(k => k < today && isActive(s.days[k]))
    .sort();
  // Chưa học ngày nào thì tính từ hôm tạo hồ sơ
  const last = days.at(-1) ?? (s.profile ? dayKey(s.profile.createdAt) : today);
  const daysAway = Math.max(0, daysBetween(last, today));
  if (daysAway >= COMEBACK_DAYS) return { comeback: true, easing: false, daysAway, goal: Math.min(COMEBACK_GOAL, full) };

  // Số ngày đã học kể từ lần quay lại gần nhất
  let i = days.length - 1;
  while (i > 0 && daysBetween(days[i - 1], days[i]) < COMEBACK_DAYS) i--;
  const ramp = i > 0 ? RAMP[days.length - i - 1] : undefined;
  if (ramp === undefined) return { comeback: false, easing: false, daysAway, goal: full };
  const goal = Math.min(full, Math.max(COMEBACK_GOAL, Math.round((full * ramp) / 5) * 5));
  return { comeback: false, easing: goal < full, daysAway, goal };
}

export type SkillKey = 'listening' | 'reading' | 'writing' | 'speaking';
export type ShortKey = 'vocab' | 'mistakes' | 'lesson' | 'drill';

export interface SkillOption {
  key: SkillKey;
  mins: number;
  done: boolean;
}

export interface ShortOption {
  key: ShortKey;
  /** Cả phần đã làm hôm nay lẫn phần còn lại. */
  mins: number;
  /** Phần đã làm hôm nay, quy ra phút. */
  spent: number;
  /** Còn việc để làm không. */
  left: boolean;
  /** Làm một phần cũng được (thẻ từ, lỗi sai); bài học thì phải học trọn. */
  divisible: boolean;
  /** Làm xong là đủ để ngày đó được tính là có học. */
  countsAsDay: boolean;
  /** Đã có từ đầu ngày. Thẻ vừa lưu hay lỗi vừa đến hạn trong hôm nay thì chưa, để kế hoạch không đổi giữa chừng. */
  ready: boolean;
  /** Nhắm vào dạng câu đang yếu: được thay phiên ngang hàng với thẻ từ và lỗi sai. */
  weak?: boolean;
}

export interface PlanItem {
  key: SkillKey | ShortKey;
  mins: number;
  done: boolean;
}

/** Lần gần nhất trước hôm nay luyện từng kỹ năng (0 = chưa bao giờ). */
export function lastPractised(s: Store, today = dayKey()): Record<SkillKey, number> {
  const latest = (list: { finishedAt: number }[]) => list.reduce((m, a) => (dayKey(a.finishedAt) < today ? Math.max(m, a.finishedAt) : m), 0);
  const real = s.attempts.filter(a => !a.focus?.length && !a.incomplete);
  return {
    listening: latest(real.filter(a => a.skill === 'listening')),
    reading: latest(real.filter(a => a.skill === 'reading')),
    writing: latest(s.writingAttempts ?? []),
    speaking: latest(s.speakingAttempts ?? []),
  };
}

/** Những việc đã làm trong ngày học gần nhất trước hôm nay, để ngày quay lại không giao lại đúng việc đó. */
export function lastDayWork(s: Store, today = dayKey()): PlanItem['key'][] {
  const day = addDays(today, -paceOf(s, today).daysAway);
  const log = s.days[day];
  const retries = s.attempts.filter(a => !!a.focus?.length && !a.incomplete && dayKey(a.finishedAt) === day);
  const skills = Object.entries(lastPractised(s, today)) as [SkillKey, number][];
  return [
    ...skills.filter(([, at]) => at > 0 && dayKey(at) === day).map(([k]) => k),
    ...((log?.cards ?? 0) >= 10 ? (['vocab'] as const) : []),
    ...((log?.lessons ?? 0) > 0 ? (['lesson'] as const) : []),
    ...(retries.some(a => a.drill) ? (['drill'] as const) : []),
    ...(retries.some(a => !a.drill) ? (['mistakes'] as const) : []),
  ];
}

/** Sắp theo nhiều tiêu chí, tiêu chí đứng trước quyết định trước; số nhỏ đứng trước. */
const byRank =
  <T,>(rank: (x: T) => number[]) =>
  (a: T, b: T) => {
    const [ra, rb] = [rank(a), rank(b)];
    const i = ra.findIndex((v, k) => v !== rb[k]);
    return i < 0 ? 0 : ra[i] - rb[i];
  };

const shortItem = (o: ShortOption, cap: number): PlanItem => {
  const mins = o.divisible ? Math.min(o.mins, cap) : o.mins;
  return { key: o.key, mins, done: o.spent > 0 && (!o.left || o.spent >= mins) };
};

/**
 * Ngày thường: một kỹ năng chính (kỹ năng lâu chưa luyện nhất) và một việc ngắn, không vượt mục tiêu;
 * mục tiêu từ 45 phút thì thêm kỹ năng thứ hai nếu còn chỗ. Ngày quay lại: đúng một việc, tối đa 10 phút.
 * Việc đã làm hôm nay luôn được xếp vào kế hoạch trước, nên đổi sang việc khác vẫn được tính.
 */
export function planDay(o: {
  skills: SkillOption[];
  shorts: ShortOption[];
  last: Record<SkillKey, number>;
  /** Việc của ngày học trước (lastDayWork); chỉ dùng cho ngày quay lại. */
  lastWork?: PlanItem['key'][];
  pace: Pick<Pace, 'comeback' | 'goal'>;
  today: string;
}): PlanItem[] {
  const { goal, comeback } = o.pace;

  if (comeback) {
    const order: PlanItem['key'][] = ['vocab', 'listening', 'lesson', 'mistakes', 'drill', 'speaking', 'reading', 'writing'];
    const pool = [
      ...o.shorts.filter(x => x.countsAsDay).map(x => ({ ...shortItem(x, COMEBACK_SHORT), started: x.spent > 0, ready: x.ready })),
      ...o.skills.map(x => ({ ...x, started: false, ready: true })),
    ].sort(byRank(x => [+!x.done, +!x.started, +!x.ready, +!!o.lastWork?.includes(x.key), order.indexOf(x.key)]));
    const pick = pool.find(x => x.done || x.mins <= COMEBACK_GOAL) ?? pool[0];
    return pick ? [{ key: pick.key, mins: pick.mins, done: pick.done }] : [];
  }

  const skills = [...o.skills].sort(
    (a, b) => Number(b.done) - Number(a.done) || (a.done ? b.mins - a.mins : 0) || o.last[a.key] - o.last[b.key],
  );
  const main = skills.find(x => x.done || x.mins <= goal) ?? skills[0];
  const plan: PlanItem[] = main ? [{ ...main }] : [];
  let room = goal - (main?.mins ?? 0);

  const cap = Math.min(SHORT_MAX, room);
  if (cap >= SHORT_MIN) {
    // Thẻ từ, lỗi sai và dạng câu yếu thay phiên nhau đứng đầu theo ngày, để không việc nào bị bỏ quên
    const turn = Math.abs(daysBetween('2025-01-01', o.today));
    const slot = (x: ShortOption) => {
      const i = x.key === 'vocab' ? 0 : x.key === 'mistakes' ? 1 : x.weak ? 2 : -1;
      return i < 0 ? 3 : (i - (turn % 3) + 3) % 3;
    };
    const short = o.shorts
      .map(x => ({ x, item: shortItem(x, cap) }))
      .filter(({ item }) => item.mins <= cap)
      .sort(byRank(({ x, item }) => [+!item.done, +!(x.spent > 0), +!x.ready, slot(x)]))[0]?.item;
    if (short) {
      plan.push(short);
      room -= short.mins;
    }
  }

  if (goal >= TWO_SKILLS_FROM) {
    const second = skills.find(x => x !== main && (x.done || x.mins <= room));
    if (second) plan.push({ ...second });
  }
  return plan;
}
