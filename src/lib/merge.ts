import type { DayLog, GrammarMistake, SpeakingAttempt, Store, WritingAttempt, WritingDraft } from './types';
import { rebuildMistakes } from './mistakes';
import { MOCK_DRAFT_KEY } from './writingMock';

// Gộp hai bản tiến độ (học trên hai máy, hoặc bản trên máy chưa kịp gửi lên khi máy chủ đã có bản mới hơn).
// Không bản nào được ghi đè cả hồ sơ: bài làm và thẻ từ gộp theo id, ngày học lấy số lớn hơn, Sổ lỗi tính lại.
// Khi hai bên cùng sửa một mục, bản `y` thắng (thường là bản của máy đang dùng). Riêng Writing/Speaking: bản `y` có thể
// chưa biết máy kia đã chấm hay ôn, nên điểm, dấu đã lưu, tiến độ ôn và nháp viết dở được giữ theo bản đi xa hơn.
// Giới hạn: một thẻ từ bị xoá trên máy này trong lúc máy kia vẫn giữ sẽ xuất hiện lại.

function byId<T extends { id: string }>(x: T[], y: T[]): T[] {
  const m = new Map<string, T>();
  for (const v of x) m.set(v.id, v);
  for (const v of y) m.set(v.id, v);
  return [...m.values()];
}

function perKey<T>(x: Record<string, T>, y: Record<string, T>, pick: (a: T | undefined, b: T | undefined) => T | undefined) {
  const out: Record<string, T> = {};
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
    const v = pick(x[k], y[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

const maxDay = (a?: DayLog, b?: DayLog): DayLog => ({
  seconds: Math.max(a?.seconds ?? 0, b?.seconds ?? 0),
  units: Math.max(a?.units ?? 0, b?.units ?? 0),
  cards: Math.max(a?.cards ?? 0, b?.cards ?? 0),
  ...(a?.newCards || b?.newCards ? { newCards: Math.max(a?.newCards ?? 0, b?.newCards ?? 0) } : {}),
  ...(a?.drills || b?.drills ? { drills: Math.max(a?.drills ?? 0, b?.drills ?? 0) } : {}),
  ...(a?.lessons || b?.lessons ? { lessons: Math.max(a?.lessons ?? 0, b?.lessons ?? 0) } : {}),
});

/** Số vé nghỉ lấy theo `y`, cộng phần quà sự kiện mới chỉ mở ở `x` (trừ vé `x` đã dùng) để quà không bị mất khi gộp. */
function mergeFreezes(x: Store, y: Store): number {
  const gifted = Object.entries(x.gifts ?? {}).reduce((n, [id, v]) => (y.gifts?.[id] ? n : n + v), 0);
  const used = x.frozenDays.filter(d => !y.frozenDays.includes(d)).length;
  return y.freezes + Math.max(0, gifted - used);
}

type Gradable = { id: string; finishedAt: number; feedback?: unknown; addedVocab?: boolean; addedMistakes?: boolean };

/** Bài Writing / buổi Speaking: bản `y` thắng, nhưng điểm và dấu "đã lưu" chỉ có ở `x` thì vẫn giữ. */
function mergeGraded<T extends Gradable>(x: T[], y: T[], extra?: (a: T, other: T) => T): T[] {
  const inX = new Map(x.map(a => [a.id, a]));
  return byId(x, y)
    .map(a => {
      const other = inX.get(a.id);
      if (!other || other === a) return a;
      const out = { ...a };
      if (!out.feedback && other.feedback) out.feedback = other.feedback;
      if (other.addedVocab) out.addedVocab = true;
      if (other.addedMistakes) out.addedMistakes = true;
      return extra ? extra(out, other) : out;
    })
    .sort((a, b) => a.finishedAt - b.finishedAt);
}

/** Dấu "đã nói lại" cộng dồn từ cả hai máy (giữ lần nói mới hơn). */
const withResaid = (a: SpeakingAttempt, other: SpeakingAttempt): SpeakingAttempt =>
  other.resaid ? { ...a, resaid: perKey(other.resaid, a.resaid ?? {}, (p, q) => Math.max(p ?? 0, q ?? 0)) } : a;

/** Câu sửa trong Sổ lỗi: mỗi lần ôn đẩy hạn ôn ra xa hơn, nên bản có hạn muộn hơn là bản đã ôn sau. */
function mergeGrammar(x: GrammarMistake[], y: GrammarMistake[]): GrammarMistake[] {
  const inX = new Map(x.map(m => [m.id, m]));
  return byId(x, y)
    .map(m => {
      const other = inX.get(m.id);
      return other && other.due > m.due ? other : m;
    })
    .sort((a, b) => b.addedAt - a.addedAt);
}

/** Nháp Writing của cùng một đề: lượt viết bắt đầu sau thắng; cùng một lượt thì bản đã viết lâu hơn thắng. */
function newerDraft(a?: WritingDraft, b?: WritingDraft): WritingDraft | undefined {
  if (!a || !b) return b ?? a;
  if (a.startedAt !== b.startedAt) return a.startedAt > b.startedAt ? a : b;
  return a.seconds > b.seconds ? a : b;
}

export function mergeStores(x: Store, y: Store): Store {
  const attempts = byId(x.attempts, y.attempts).sort((a, b) => a.finishedAt - b.finishedAt);

  // Thẻ từ: theo id, rồi bỏ trùng chữ (hai máy cùng lưu một từ thì id khác nhau)
  const seen = new Set<string>();
  const words = byId(x.words, y.words)
    .sort((a, b) => b.addedAt - a.addedAt)
    .filter(w => {
      const k = w.word.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

  // Writing: nháp của bài đã nộp ở máy bất kỳ (bài lẻ, bản sửa, hay thi 60 phút) thì bỏ, như nháp Reading/Listening
  const writingAttempts = mergeGraded<WritingAttempt>(x.writingAttempts ?? [], y.writingAttempts ?? []);
  const doneW = new Set(writingAttempts.map(a => (a.mockId ? `${MOCK_DRAFT_KEY}:${a.startedAt}` : `${a.promptId}:${a.startedAt}`)));
  const writingDrafts = perKey(x.writingDrafts ?? {}, y.writingDrafts ?? {}, newerDraft);
  for (const [k, d] of Object.entries(writingDrafts)) if (doneW.has(`${k}:${d.startedAt}`)) delete writingDrafts[k];

  // Bản nháp của bài đã nộp (ở máy bất kỳ) thì bỏ, để không hiện "Làm tiếp" cho bài đã xong
  const submitted = new Set(attempts.map(a => `${a.testId}:${a.skill}:${a.startedAt}`));
  const drafts = perKey(x.drafts, y.drafts, (a, b) => b ?? a);
  for (const [k, d] of Object.entries(drafts)) {
    const [testId, skill] = k.split(':');
    if (submitted.has(`${testId}:${skill}:${d.startedAt}`)) delete drafts[k];
  }

  return {
    ...x,
    ...y,
    version: 1,
    updatedAt: Math.max(x.updatedAt ?? 0, y.updatedAt ?? 0),
    profile: y.profile ?? x.profile,
    attempts,
    drafts,
    days: perKey(x.days, y.days, maxDay),
    journal: perKey(x.journal, y.journal, (a, b) => b ?? a),
    words,
    mistakes: rebuildMistakes(attempts, k => (k in y.mistakes ? y.mistakes[k].reason : x.mistakes[k]?.reason)),
    highlights: perKey(x.highlights, y.highlights, (a, b) => b ?? a),
    freezes: mergeFreezes(x, y),
    frozenDays: [...new Set([...x.frozenDays, ...y.frozenDays])].sort(),
    ...(x.gifts || y.gifts ? { gifts: { ...x.gifts, ...y.gifts } } : {}),
    lessons: perKey(x.lessons ?? {}, y.lessons ?? {}, (a, b) => ({
      ...a,
      ...b,
      done: !!(a?.done || b?.done),
      checks: { ...b?.checks, ...a?.checks },
    })),
    writingAttempts,
    writingDrafts,
    speakingAttempts: mergeGraded(x.speakingAttempts ?? [], y.speakingAttempts ?? [], withResaid),
    grammarMistakes: mergeGrammar(x.grammarMistakes ?? [], y.grammarMistakes ?? []),
  };
}
