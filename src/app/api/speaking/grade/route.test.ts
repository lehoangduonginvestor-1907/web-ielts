import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AutoGradeRequest } from '@/lib/autoGrade';

// Route chấm Speaking chạy thật, chỉ thay cookie đăng nhập và lượt gọi model bằng bản giả
vi.mock('@/lib/session', () => ({ currentRole: async () => 'learner' }));
const autoGrade = vi.fn();
vi.mock('@/lib/autoGrade', () => ({ autoGrade, AutoGradeError: class AutoGradeError extends Error {} }));

const { POST } = await import('./route');
const { AutoGradeError } = await import('@/lib/autoGrade');
const { clearGradeCache } = await import('@/lib/gradeGuard');

const BANDS = { fc: 6, lr: 5, gra: 5, p: 6 };
const grade = (bands: Partial<typeof BANDS> = BANDS, audible = true) => ({
  listeningCheck: { candidateAudible: audible, examinerAudible: true, candidateSpeakingSeconds: 300, audioIssuesVi: '' },
  assessment: Object.fromEntries(Object.entries(bands).map(([k, band]) => [k, { evidence: 'e', notesVi: 'n', band }])),
  flags: { memorisedDelivery: false, nonEnglishSpeech: false, offTopic: false },
  confidence: 'medium',
  confidenceVi: '',
  summaryVi: 'Clear answers.',
  strengthsVi: [],
  prioritiesVi: [],
  utteranceFixes: [],
  pronunciationTipsVi: [],
  suggestedVocab: [],
});

const META = { topicId: 's-food', mode: 'part1', parts: [1], seconds: 240, recordingKind: 'conversation', timeline: [{ t: 0, event: 'part1' }], typedAnswers: 1 };

function send(meta: unknown = META, audio: Blob | null = new Blob(['sound'], { type: 'audio/webm;codecs=opus' })) {
  const form = new FormData();
  form.append('meta', typeof meta === 'string' ? meta : JSON.stringify(meta));
  if (audio) form.append('audio', audio);
  return POST(new Request('http://localhost/api/speaking/grade', { method: 'POST', body: form }));
}

/** Bộ chấm giả: đưa câu trả lời của model qua đúng hàm đọc mà route truyền vào. */
const modelAnswers = (raw: unknown) =>
  autoGrade.mockImplementation(async (req: AutoGradeRequest<unknown>) => ({ data: req.parse(JSON.stringify(raw)), label: 'Gemini 4 Neon' }));

beforeEach(() => {
  clearGradeCache();
  autoGrade.mockReset();
});

describe('POST /api/speaking/grade with a recording', () => {
  it('sends the recording and the session details, and returns the bands', async () => {
    modelAnswers(grade());
    const res = await send();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.feedback.scores).toMatchObject({ ...BANDS, overall: 5.5 });
    expect(body.feedback).toMatchObject({ gradedBy: 'Gemini 4 Neon', gradedFrom: 'audio' });
    expect(body.feedback.gradingNotesVi.join(' ')).toMatch(/1 typed answer/);

    const req = autoGrade.mock.calls[0][0] as AutoGradeRequest<unknown>;
    expect(req).toMatchObject({ kind: 'speaking', audio: { mimeType: 'audio/webm', base64: Buffer.from('sound').toString('base64'), seconds: 240 } });
    expect(req.prompt).toContain('Parts practised: Part 1 (mode: part1)');
  });

  it('grades the same recording only once when the learner presses the button again', async () => {
    modelAnswers(grade());
    await Promise.all([send(), send()]);
    await send();
    expect(autoGrade).toHaveBeenCalledTimes(1);
  });

  it('treats a missing band as an unusable answer', async () => {
    modelAnswers(grade({ fc: 6, lr: 5, gra: 5 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await send()).status).toBe(503);
  });

  it('asks the learner to check the microphone when the voice cannot be heard', async () => {
    modelAnswers(grade({}, false));
    const res = await send();
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/could not hear your voice/);
  });

  it('passes on why automatic grading was not possible', async () => {
    autoGrade.mockRejectedValue(new AutoGradeError('Gemini is too busy.'));
    const res = await send();
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('Gemini is too busy.');
  });

  it('rejects bad uploads without calling a model', async () => {
    expect((await send('not json')).status).toBe(400);
    expect((await send({ ...META, topicId: 'nope' })).status).toBe(400);
    expect((await send(META, null)).status).toBe(400);
    expect((await send(META, new Blob([new Uint8Array(15 * 1024 * 1024)]))).status).toBe(413);
    expect(autoGrade).not.toHaveBeenCalled();
  });
});
