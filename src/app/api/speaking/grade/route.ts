import { currentRole } from '@/lib/session';
import { autoGrade, AutoGradeError } from '@/lib/autoGrade';
import { buildSpeakingManualPrompt, MANUAL_GRADE_LABEL, type SpeakingSession } from '@/lib/manualGrade';
import { dedupeGrade, extractJson, hashKey, missingBands, parseGrade } from '@/lib/gradeGuard';
import { overallBand, wholeBand } from '@/lib/ieltsRubric';
import { findSpeakingTopic } from '@/lib/speakingTopics';
import type { SpeakingFeedback, SpeakingMode, SpeakingPartNum, SpeakingSentenceFix, SpeakingTimelineMark } from '@/lib/types';

// Nghe cả buổi nói rồi chấm có thể mất vài phút
export const maxDuration = 300;

const SPEAKING_CRITERIA = ['fc', 'lr', 'gra', 'p'] as const;
/** Gửi kèm trong yêu cầu tới Gemini được tối đa 20 MB sau khi mã hoá base64. */
const MAX_AUDIO_BYTES = 14 * 1024 * 1024;
const TOO_LARGE = 'This recording is too large to grade automatically. Grade it by hand below.';

type Crit = 'fc' | 'lr' | 'gra' | 'p';

interface CriterionAssessment {
  evidence: string;
  notesVi: string;
  band: number;
}

interface RawSpeakingGrade {
  attemptId?: string;
  listeningCheck: {
    candidateAudible: boolean;
    examinerAudible: boolean;
    candidateSpeakingSeconds: number;
    audioIssuesVi: string;
  };
  assessment: Record<Crit, CriterionAssessment>;
  flags: { memorisedDelivery: boolean; nonEnglishSpeech: boolean; offTopic: boolean };
  confidence: 'low' | 'medium' | 'high';
  confidenceVi: string;
  summaryVi: string;
  strengthsVi: string[];
  prioritiesVi: string[];
  utteranceFixes: SpeakingSentenceFix[];
  pronunciationTipsVi: string[];
  suggestedVocab: { word: string; pos: string; vi: string; context: string }[];
}

function finalizeSpeakingGrade(
  raw: RawSpeakingGrade,
  opts: { parts: SpeakingPartNum[]; typedAnswers: number; recordingKind: 'conversation' | 'candidate' },
  modelLabel: string,
): { feedback?: SpeakingFeedback; error?: string; status?: number } {
  if (!raw?.assessment || raw.listeningCheck?.candidateAudible === false) {
    const why = raw?.listeningCheck?.audioIssuesVi?.trim();
    return {
      error: `Gemini could not hear your voice clearly enough in the recording to grade it.${why ? ` (${why})` : ''} Check your microphone and try practicing again.`,
      status: 422,
    };
  }

  const fc = wholeBand(raw.assessment.fc?.band);
  const lr = wholeBand(raw.assessment.lr?.band);
  const gra = wholeBand(raw.assessment.gra?.band);
  const p = wholeBand(raw.assessment.p?.band);

  const notes: string[] = [];
  let confidence = raw.confidence ?? 'medium';
  const spoke = raw.listeningCheck?.candidateSpeakingSeconds ?? 0;
  if (spoke > 0 && spoke < 60) {
    confidence = 'low';
    notes.push(`You spoke for only about ${spoke} seconds — too brief for a reliable band estimate.`);
  }
  if (!opts.parts.includes(3)) notes.push('This session did not include Part 3, so there is limited evidence to confirm Band 7+ (abstract discussion).');
  if (opts.typedAnswers) notes.push(`${opts.typedAnswers} typed answer(s) were excluded because IELTS Speaking grades spoken performance only.`);
  if (opts.recordingKind === 'candidate') notes.push('This recording contains only your voice (without the examiner audio), so question relevance was checked against the topic prompt list.');
  if (raw.flags?.memorisedDelivery) notes.push('Some responses sounded memorised or recited — these are not rewarded with higher bands.');
  if (raw.flags?.nonEnglishSpeech) notes.push('Non-English speech was detected and excluded from the assessment.');
  if (raw.flags?.offTopic) notes.push('Several answers did not directly address the questions asked, lowering Fluency & Coherence.');
  if (raw.listeningCheck?.audioIssuesVi?.trim()) notes.push(`Audio note: ${raw.listeningCheck.audioIssuesVi.trim()}`);

  const feedback: SpeakingFeedback = {
    scores: { fc, lr, gra, p, overall: overallBand([fc, lr, gra, p]) },
    gradedBy: modelLabel,
    gradedFrom: 'audio',
    confidence,
    confidenceVi: raw.confidenceVi,
    gradingNotesVi: notes,
    summaryVi: raw.summaryVi ?? '',
    strengthsVi: Array.isArray(raw.strengthsVi) ? raw.strengthsVi : [],
    prioritiesVi: Array.isArray(raw.prioritiesVi) ? raw.prioritiesVi : [],
    criteriaNotesVi: {
      fc: raw.assessment.fc?.notesVi ?? '',
      lr: raw.assessment.lr?.notesVi ?? '',
      gra: raw.assessment.gra?.notesVi ?? '',
      p: raw.assessment.p?.notesVi ?? '',
    },
    utteranceFixes: (Array.isArray(raw.utteranceFixes) ? raw.utteranceFixes : []).filter(f => f?.original?.trim() && f?.improved?.trim()),
    pronunciationTipsVi: Array.isArray(raw.pronunciationTipsVi) ? raw.pronunciationTipsVi : [],
    suggestedVocab: Array.isArray(raw.suggestedVocab) ? raw.suggestedVocab : [],
  };

  return { feedback };
}

/** Không nghe rõ giọng thì được phép thiếu điểm (sẽ báo lỗi micro), còn lại phải đủ bốn tiêu chí. */
const missingSpeakingBands = (raw: RawSpeakingGrade) =>
  raw.listeningCheck?.candidateAudible === false ? [] : missingBands(raw.assessment, SPEAKING_CRITERIA);

/** Kiểu audio từ MediaRecorder (vd. "audio/webm;codecs=opus") sang kiểu Gemini nhận. */
function geminiAudioType(type: string): string {
  const base = (type || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (base === 'audio/mp4' || base === 'audio/x-m4a') return 'audio/m4a';
  return base === 'video/webm' ? 'audio/webm' : base;
}

/** Đọc thông tin buổi nói gửi kèm bản ghi. Mọi trường đều đi vào lời nhắc nên chỉ giữ giá trị đúng kiểu. */
function readSession(meta: unknown): { topicId: string; session: SpeakingSession } | null {
  let m: Partial<SpeakingSession> & { topicId?: unknown };
  try {
    m = JSON.parse(String(meta));
  } catch {
    return null;
  }
  if (!m || typeof m.topicId !== 'string') return null;
  const parts = Array.isArray(m.parts) ? m.parts.filter(p => p === 1 || p === 2 || p === 3) : [];
  return {
    topicId: m.topicId,
    session: {
      id: 'auto',
      mode: m.mode === 'part1' || m.mode === 'part2' || m.mode === 'part3' ? m.mode : 'full',
      parts: parts.length ? parts : [1, 2, 3],
      seconds: Math.max(0, Number(m.seconds) || 0),
      recordingKind: m.recordingKind === 'conversation' ? 'conversation' : 'candidate',
      timeline: Array.isArray(m.timeline) ? m.timeline.slice(0, 50) : [],
      typedAnswers: Math.max(0, Math.round(Number(m.typedAnswers) || 0)),
    },
  };
}

/** Chấm bằng một nút: nhận bản ghi, app tự gửi cho Gemini nghe. */
async function gradeRecording(req: Request): Promise<Response> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: 'The recording did not arrive. Check your connection and try again.' }, { status: 400 });
  }
  const meta = readSession(form.get('meta'));
  const topic = meta ? findSpeakingTopic(meta.topicId) : undefined;
  const audio = form.get('audio');
  if (!meta || !topic) return Response.json({ error: 'Speaking topic not found for this session.' }, { status: 400 });
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: 'This session has no recording to grade.' }, { status: 400 });
  if (audio.size > MAX_AUDIO_BYTES) return Response.json({ error: TOO_LARGE }, { status: 413 });

  const { session } = meta;
  const bytes = new Uint8Array(await audio.arrayBuffer());
  const prompt = buildSpeakingManualPrompt({ topic, attempt: session });
  try {
    const { data, label } = await dedupeGrade(hashKey('speaking', prompt, bytes), () =>
      autoGrade({
        kind: 'speaking',
        prompt,
        audio: { mimeType: geminiAudioType(audio.type), base64: Buffer.from(bytes).toString('base64'), seconds: session.seconds },
        browserKey: req.headers.get('x-gemini-key') ?? undefined,
        parse: text => parseGrade<RawSpeakingGrade>(text, missingSpeakingBands),
      }),
    );
    const out = finalizeSpeakingGrade(
      data,
      { parts: session.parts, typedAnswers: session.typedAnswers, recordingKind: session.recordingKind ?? 'candidate' },
      label,
    );
    if (!out.feedback) return Response.json({ error: out.error || 'Could not grade this Speaking session.' }, { status: out.status ?? 422 });
    return Response.json({ feedback: out.feedback, model: label });
  } catch (e) {
    if (!(e instanceof AutoGradeError)) console.error('[grade] speaking', e);
    return Response.json({ error: e instanceof AutoGradeError ? e.message : 'Automatic grading failed. Your session is saved.' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if ((await currentRole()) !== 'learner') {
    return new Response('Unauthorized', { status: 401 });
  }

  const contentType = req.headers.get('content-type') ?? '';
  if (contentType.includes('multipart/form-data')) return gradeRecording(req);

  // Kết quả người học dán từ Gemini (thanh Gemini của Chrome / gemini.google.com)
  if (contentType.includes('application/json')) {
    let body: {
      topicId?: string;
      attemptId?: string;
      mode?: SpeakingMode;
      parts?: SpeakingPartNum[];
      seconds?: number;
      recordingKind?: 'conversation' | 'candidate';
      timeline?: SpeakingTimelineMark[];
      typedAnswers?: number;
      manualJson?: string;
    };
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: 'Invalid request payload.' }, { status: 400 });
    }

    const topic = body.topicId ? findSpeakingTopic(body.topicId) : undefined;
    if (!topic) {
      return Response.json({ error: 'Speaking topic not found for this session.' }, { status: 400 });
    }

    const cleaned = extractJson(body.manualJson ?? '');
    let raw: RawSpeakingGrade | null = null;
    try {
      raw = JSON.parse(cleaned) as RawSpeakingGrade;
    } catch {
      raw = null;
    }
    if (!raw || typeof raw !== 'object' || !raw.assessment) {
      return Response.json(
        { error: 'This is not a complete grading result. If Gemini’s JSON stops in the middle, ask it to send the complete JSON again; then click the copy icon on the JSON box and paste here.' },
        { status: 400 },
      );
    }
    const missing = missingSpeakingBands(raw);
    if (missing.length) {
      return Response.json(
        {
          error: `The pasted JSON has no band score for ${missing.join(', ')}. It may have been cut off — copy the entire JSON block from Gemini and try again.`,
        },
        { status: 400 },
      );
    }

    if (body.attemptId && raw.attemptId && raw.attemptId.trim() !== body.attemptId.trim()) {
      return Response.json(
        { error: 'This JSON result belongs to a different Speaking session (session ID mismatch).' },
        { status: 400 },
      );
    }

    const parts: SpeakingPartNum[] = body.parts?.length ? body.parts : [1, 2, 3];
    const recordingKind = body.recordingKind ?? 'candidate';
    const typedAnswers = Math.max(0, body.typedAnswers ?? 0);
    const out = finalizeSpeakingGrade(raw, { parts, typedAnswers, recordingKind }, MANUAL_GRADE_LABEL);
    if (!out.feedback) {
      return Response.json({ error: out.error || 'Could not grade this Speaking session.' }, { status: out.status ?? 422 });
    }
    return Response.json({ feedback: out.feedback, model: MANUAL_GRADE_LABEL });
  }

  return Response.json(
    { error: 'Paste the grading JSON from Gemini — follow the steps under “Grade your session with Gemini”.' },
    { status: 400 },
  );
}
