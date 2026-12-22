import type { DayLog, SpeakingAttempt, Store } from './types';
import { rebuildMistakes } from './mistakes';
import { MOCK_DRAFT_KEY } from './writingMock';

// Gộp hai bản tiến độ (học trên hai máy, hoặc bản trên máy chưa kịp gửi lên khi máy chủ đã có bản mới hơn).
// Không bản nào được ghi đè cả hồ sơ: bài làm và thẻ từ gộp theo id, ngày học lấy số lớn hơn, Sổ lỗi tính lại.
// Khi hai bên cùng sửa một mục, bản `y` thắng (thường là bản của máy đang dùng).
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

/** Buổi Speaking: bản `y` thắng như các bài khác, riêng dấu "đã nói lại" thì cộng dồn từ cả hai máy (giữ lần nói mới hơn). */
function mergeSpeaking(x: SpeakingAttempt[], y: SpeakingAttempt[]): SpeakingAttempt[] {
  const inX = new Map(x.map(a => [a.id, a]));
  return byId(x, y)
    .map(a => {
      const other = inX.get(a.id)?.resaid;
      if (!other || other === a.resaid) return a;
      return { ...a, resaid: perKey(other, a.resaid ?? {}, (p, q) => Math.max(p ?? 0, q ?? 0)) };
    })
    .sort((a, b) => a.finishedAt - b.finishedAt);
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
  const writingAttempts = byId(x.writingAttempts ?? [], y.writingAttempts ?? []).sort((a, b) => a.finishedAt - b.finishedAt);
  const doneW = new Set(writingAttempts.map(a => (a.mockId ? `${MOCK_DRAFT_KEY}:${a.startedAt}` : `${a.promptId}:${a.startedAt}`)));
  const writingDrafts = perKey(x.writingDrafts ?? {}, y.writingDrafts ?? {}, (a, b) => b ?? a);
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
    speakingAttempts: mergeSpeaking(x.speakingAttempts ?? [], y.speakingAttempts ?? []),
    grammarMistakes: byId(x.grammarMistakes ?? [], y.grammarMistakes ?? []).sort((a, b) => b.addedAt - a.addedAt),
  };
}
