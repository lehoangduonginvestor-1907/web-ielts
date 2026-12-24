import 'server-only';
import { costUsd, reserveBudget, settleBudget, type GradeKind, type Reservation } from './gradeBudget';

// Chấm bài bằng một nút. Thử lần lượt:
//   1. Model trả phí (Gemini 4 Neon, GEMINI_GRADE_KEY) khi ngân sách tháng còn đủ.
//   2. Model miễn phí (GEMINI_API_KEY) khi hết ngân sách hoặc bước 1 lỗi: Gemini 4 Helium, nó quá tải thì Gemini 4 Hydrogen.
//   3. Mọi model đều lỗi thì báo lỗi, giao diện mở phần chấm tay (dán kết quả từ Gemini trong Chrome).
// Lời nhắc gửi đi giống hệt lời nhắc chấm tay, nên ba cách chấm theo cùng một thước đo.

const paidModel = () => process.env.GRADE_PAID_MODEL?.trim() || 'gemini-4-neon';
const freeModels = () => {
  const list = (process.env.GRADE_FREE_MODELS ?? '').split(',').map(m => m.trim()).filter(Boolean);
  return list.length ? list : ['gemini-4-helium', 'gemini-4-hydrogen'];
};
const paidKey = () => process.env.GEMINI_GRADE_KEY?.trim() ?? '';

/** Trần cho phần suy luận + câu trả lời của một lượt chấm; cũng là mức dùng để giữ chỗ ngân sách. */
const MAX_OUTPUT_TOKENS = 20_000;
/** Audio được tính 32 token mỗi giây. */
const AUDIO_TOKENS_PER_SECOND = 32;

/** Toàn bộ các lần thử phải xong trước khi Vercel cắt route (maxDuration = 300 giây). */
const TOTAL_MS = 280_000;
/** Bỏ dở một lượt trả phí vẫn mất tiền, nên cho nó gần hết thời gian, chỉ chừa đủ một lượt miễn phí ngắn. */
const PAID_TIMEOUT_MS = 230_000;
/** Áp dụng khi sau model này còn model miễn phí khác để thử; model cuối cùng được dùng hết thời gian còn lại. */
const FREE_TIMEOUT_MS = 150_000;
/** Còn ít hơn mức này thì không bắt đầu một lượt gọi mới nữa. */
const MIN_CALL_MS = 45_000;
/**
 * Model miễn phí hay báo quá tải: hỏi hết danh sách mà chưa được thì chờ rồi hỏi lại.
 * Mỗi lần bị báo quá tải vẫn trừ một lượt trong hạn mức ngày (20 lượt mỗi model, thử 24/12/2026), nên chỉ hỏi lại hai lần.
 */
const FREE_WAITS = [15_000, 45_000];

/** "gemini-4-neon" → "Gemini 4 Neon" */
export const modelLabel = (model: string) =>
  model
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

export interface AutoGradeRequest<T> {
  kind: GradeKind;
  prompt: string;
  audio?: { mimeType: string; base64: string; seconds: number };
  /** Key miễn phí người học tự nhập trong Journal, dùng khi máy chủ không có GEMINI_API_KEY. */
  browserKey?: string;
  /** Đọc câu trả lời thành kết quả chấm; ném lỗi khi thiếu điểm hoặc JSON hỏng. */
  parse: (text: string) => T;
}

/** Không chấm tự động được; `message` hiện thẳng cho người học. */
export class AutoGradeError extends Error {}

type Outcome =
  | { ok: true; text: string; usd: number }
  /** billed: Google có thể đã tính tiền (hết giờ chờ, đứt mạng giữa chừng). retry: lỗi tạm thời, thử lại có ích. */
  | { ok: false; why: string; retry: boolean; billed: boolean };

interface InteractionResponse {
  output_text?: string;
  steps?: { type?: string; content?: { text?: string }[] }[];
  usage?: { total_input_tokens?: number; total_output_tokens?: number; total_thought_tokens?: number };
  error?: { message?: string };
}

function outputText(res: InteractionResponse): string {
  if (res.output_text) return res.output_text;
  const last = res.steps?.filter(s => s.type === 'model_output').at(-1);
  return last?.content?.map(c => c.text ?? '').join('') ?? '';
}

async function callModel(model: string, apiKey: string, req: AutoGradeRequest<unknown>, timeoutMs: number): Promise<Outcome> {
  const content = [
    { type: 'text', text: req.prompt },
    ...(req.audio ? [{ type: 'audio', mime_type: req.audio.mimeType, data: req.audio.base64 }] : []),
  ];
  let status = 0;
  let body: InteractionResponse;
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        model,
        input: [{ type: 'user_input', content }],
        response_format: { type: 'text', mime_type: 'application/json' },
        generation_config: { thinking_level: 'high', max_output_tokens: MAX_OUTPUT_TOKENS },
        store: false,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    status = r.status;
    body = (await r.json()) as InteractionResponse;
  } catch (e) {
    const timedOut = e instanceof Error && /timeout|abort/i.test(`${e.name} ${e.message}`);
    if (status >= 400) return { ok: false, why: `HTTP ${status}`, retry: status >= 500, billed: false };
    return { ok: false, why: timedOut ? 'took too long' : 'connection dropped', retry: !timedOut, billed: true };
  }
  if (status !== 200) {
    const why = `HTTP ${status}: ${body.error?.message ?? 'no details'}`;
    // Hết lượt trong ngày hoặc gói không có model này thì thử lại cũng vô ích
    const noQuota = status === 429 && /per day|limit:\s*0\b/i.test(why);
    return { ok: false, why, retry: status >= 500 || (status === 429 && !noQuota), billed: false };
  }
  const u = body.usage;
  return {
    ok: true,
    text: outputText(body),
    // Không có số token thì tính như đã dùng hết mức
    usd: u ? costUsd(model, u.total_input_tokens ?? 0, (u.total_output_tokens ?? 0) + (u.total_thought_tokens ?? 0)) : maxCostUsd(model, req),
  };
}

/** Số tiền nhiều nhất một lượt chấm có thể tốn. */
function maxCostUsd(model: string, req: AutoGradeRequest<unknown>): number {
  const textTokens = Math.ceil(req.prompt.length / 3); // thực đo khoảng 4 ký tự mỗi token
  const audioTokens = Math.ceil((req.audio?.seconds ?? 0) * AUDIO_TOKENS_PER_SECOND * 1.1);
  return costUsd(model, textTokens + audioTokens, MAX_OUTPUT_TOKENS);
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const log = (model: string, what: string) => console.warn(`[grade] ${model}: ${what}`);

async function tryPaid<T>(req: AutoGradeRequest<T>, deadline: number): Promise<T | null> {
  const model = paidModel();
  let held: Reservation | null;
  try {
    held = await reserveBudget(maxCostUsd(model, req));
  } catch (e) {
    // Không đọc hoặc ghi được sổ chi phí thì không tiêu tiền
    log(model, `skipped, budget file problem (${e instanceof Error ? e.message : e})`);
    return null;
  }
  if (!held) {
    log(model, 'skipped, monthly budget reached');
    return null;
  }

  let usd = 0;
  let data: T | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const out = await callModel(model, paidKey(), req, Math.min(PAID_TIMEOUT_MS, deadline - Date.now()));
    if (out.ok) {
      usd = out.usd;
      try {
        data = req.parse(out.text);
      } catch (e) {
        // Đã trả tiền cho câu trả lời hỏng: không trả thêm lần nữa, chuyển sang model miễn phí
        log(model, `unusable answer (${e instanceof Error ? e.message : e})`);
      }
      break;
    }
    log(model, out.why);
    if (out.billed) {
      usd = held.usd;
      break;
    }
    if (!out.retry || attempt === 1) break;
    await sleep(3_000);
  }
  await settleBudget(held, usd, data ? req.kind : undefined).catch(e => log(model, `could not update the budget file (${e})`));
  return data;
}

async function tryFree<T>(req: AutoGradeRequest<T>, apiKey: string, deadline: number): Promise<{ data: T; model: string } | null> {
  let models = freeModels();
  for (let round = 0; models.length; round++) {
    for (const model of models) {
      const left = deadline - Date.now();
      if (left < MIN_CALL_MS) return null;
      const out = await callModel(model, apiKey, req, models.length > 1 ? Math.min(FREE_TIMEOUT_MS, left) : left);
      if (out.ok) {
        try {
          return { data: req.parse(out.text), model };
        } catch (e) {
          log(model, `unusable answer (${e instanceof Error ? e.message : e})`);
        }
      } else {
        log(model, out.why);
        if (!out.retry) models = models.filter(m => m !== model);
      }
    }
    const wait = FREE_WAITS[round];
    if (wait === undefined) return null;
    if (models.length) await sleep(wait);
  }
  return null;
}

export async function autoGrade<T>(req: AutoGradeRequest<T>): Promise<{ data: T; label: string }> {
  const deadline = Date.now() + TOTAL_MS;
  const paid = paidKey();
  const free = process.env.GEMINI_API_KEY?.trim() || req.browserKey?.trim() || '';
  if (!paid && !free) {
    throw new AutoGradeError('Automatic grading is not set up on this server yet. You can still grade this by hand below.');
  }

  if (paid) {
    const data = await tryPaid(req, deadline);
    if (data) return { data, label: modelLabel(paidModel()) };
  }
  // Hai biến trỏ cùng một key trả phí thì lượt "miễn phí" vẫn mất tiền mà không vào sổ: bỏ qua
  if (free && free !== paid) {
    const got = await tryFree(req, free, deadline);
    if (got) return { data: got.data, label: `${modelLabel(got.model)} (free)` };
  }
  throw new AutoGradeError('Gemini is too busy to grade this right now. Your work is saved — try again in a few minutes, or grade it by hand below.');
}
