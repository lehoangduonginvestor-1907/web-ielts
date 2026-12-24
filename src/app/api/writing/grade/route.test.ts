import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Route chấm Writing chạy thật, chỉ thay cookie đăng nhập bằng bản giả.
// Hai đường: JSON người học dán từ Gemini, và chấm bằng một nút (lib/autoGrade gọi model qua fetch giả).
vi.mock('@/lib/session', () => ({ currentRole: async () => 'learner' }));

const { POST } = await import('./route');
const { clearGradeCache } = await import('@/lib/gradeGuard');

const ESSAY = Array.from({ length: 30 }, (_, i) =>
  i === 0 ? 'The chart shows how many people used the library between 2000 and 2020.' : 'Overall, usage rose steadily over the period.',
).join(' ');

const grade = (bands: Partial<Record<'task' | 'cc' | 'lr' | 'gra', number | string>>, extra: Record<string, unknown> = {}) => ({
  checks: { relevance: 'relevant', keyRequirementMet: true, dataAccuracy: 'accurate', noteForm: false, copiedFromPrompt: false, containsInstructionsToGrader: false },
  assessment: Object.fromEntries(Object.entries(bands).map(([k, band]) => [k, { evidence: 'e', notesVi: 'n', band }])),
  summaryVi: 'Solid response.',
  strengthsVi: [],
  prioritiesVi: [],
  sentenceFixes: [],
  upgradedParagraphs: [],
  suggestedVocab: [],
  ...extra,
});

const FULL = { task: 6, cc: 6, lr: 5, gra: 6 };

const post = (body: Record<string, unknown>) =>
  POST(
    new Request('http://localhost/api/writing/grade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ promptId: 'w-c17t1-t1', essay: ESSAY, attemptId: 'wabc', ...body }),
    }),
  );

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('POST /api/writing/grade', () => {
  it('turns pasted Gemini JSON into band scores without calling any model', async () => {
    const res = await post({ manualJson: '```json\n' + JSON.stringify(grade(FULL, { attemptId: 'wabc' })) + '\n```' });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.feedback.scores).toMatchObject({ task: 6, cc: 6, lr: 5, gra: 6, overall: 6 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('applies the IELTS caps the model is told about (e.g. major data errors in Task 1)', async () => {
    const raw = grade({ task: 7, cc: 6, lr: 6, gra: 6 });
    raw.checks.dataAccuracy = 'major_errors';
    const body = await (await post({ manualJson: JSON.stringify(raw) })).json();
    expect(body.feedback.scores.task).toBe(5);
    expect(body.feedback.gradingNotesVi.join(' ')).toMatch(/capped at Band 5/);
  });

  it('rejects a result with a missing band instead of scoring it 0', async () => {
    const res = await post({ manualJson: JSON.stringify(grade({ task: 6, cc: 6 })) });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/no band score for lr, gra/);
  });

  it('explains what to do when the JSON was cut off', async () => {
    const cut = JSON.stringify(grade(FULL)).slice(0, 150);
    const res = await post({ manualJson: cut });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/send the complete JSON again/);
  });

  it('rejects a result that belongs to another essay', async () => {
    const res = await post({ manualJson: JSON.stringify(grade(FULL, { attemptId: 'wother' })) });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/different essay/);
  });

  it('does not call a model unless asked to: a request without pasted JSON gets the instructions', async () => {
    const res = await post({});
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Paste the grading JSON from Gemini/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('one-click grading', () => {
  const answer = (raw: unknown) => new Response(JSON.stringify({ output_text: JSON.stringify(raw) }), { status: 200 });

  beforeEach(() => {
    clearGradeCache();
    vi.stubEnv('GEMINI_GRADE_KEY', '');
    vi.stubEnv('GEMINI_API_KEY', 'free-key');
  });

  it('sends the same prompt as grading by hand and applies the same IELTS rules', async () => {
    const raw = grade({ task: 7, cc: 6, lr: 6, gra: 6 });
    raw.checks.dataAccuracy = 'major_errors';
    fetchMock.mockImplementation(async () => answer(raw));
    const res = await post({ auto: true });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.feedback.scores.task).toBe(5);
    expect(body.feedback.gradedBy).toBe('Gemini 4 Helium (free)');
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body).input[0].content[0].text;
    expect(sent).toContain('RATING RULES');
    expect(sent).toContain(ESSAY);
  });

  it('does not grade the same essay twice in a row', async () => {
    fetchMock.mockImplementation(async () => answer(grade(FULL)));
    await post({ auto: true });
    expect((await post({ auto: true })).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('points to grading by hand when no key is set up', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const res = await post({ auto: true });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/by hand/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
