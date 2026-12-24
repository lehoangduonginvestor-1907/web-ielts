'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Behavior,
  FunctionResponseScheduling,
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import {
  ArrowLeft,
  Check,
  Clock,
  Download,
  Layers,
  Loader2,
  Mic,
  MicOff,
  NotebookPen,
  PhoneOff,
  Send,
  Volume2,
} from 'lucide-react';
import type {
  SpeakingAttempt,
  SpeakingFeedback,
  SpeakingMode,
  SpeakingTimelineMark,
  SpeakingTopic,
  SpeakingTurn,
} from '@/lib/types';
import { getAudioBlob, saveAudioBlob } from '@/lib/audioStore';
import {
  addGrammarMistakes,
  addWord,
  hasWord,
  logSeconds,
  recordSpeakingAttempt,
  updateSpeakingAttempt,
  useStore,
} from '@/lib/store';
import { useStudyTimer } from '@/lib/hooks';
import { geminiHeaders } from '@/lib/geminiKey';
import { readGradeResponse } from '@/lib/gradeClient';
import { buildSpeakingManualPrompt, speakingSession } from '@/lib/manualGrade';
import { speakingTierOf } from '@/lib/progress';
import { fmtBand } from '@/lib/band';
import { fmtClock, fmtDuration } from '@/lib/dates';
import { pickRecorderMime } from '@/lib/micRecorder';
import {
  EXAM_STAGES,
  LONG_TURN_SECONDS,
  PREP_SECONDS,
  examinerPrompt,
  goAwayMs,
  initialStageForMode,
  longTurnOver,
  openingCue,
  partsForMode,
  resumeCue,
  stageToPart,
  type ExamStage,
} from '@/lib/examiner';
import GeminiContextPanel from '../GeminiContextPanel';
import GeminiGradeGuide from '../GeminiGradeGuide';
import { MascotLoading, SealMascot } from '../Mascots';
import { AttemptHistoryButton, AttemptHistoryList } from '../AttemptHistory';
import { speakingHistory } from '@/lib/history';
import { SayAgainFocus, SayAgainProvider, SayAgainRest } from './SayAgain';
import TopicPrep from './TopicPrep';
import NextStep from '../NextStep';
import { followUpTopic, speakingLesson } from '@/lib/nextStep';

type Phase = 'intro' | 'live' | 'review';
/** ok = đang nối; reconnecting = đang tự nối lại; lost = đã thử hết số lần, chờ người học bấm. */
type Line = 'ok' | 'reconnecting' | 'lost';

interface LiveToken {
  token: string;
  models?: { extended?: string; standard?: string };
}

const RETRY_WAITS = [0, 1500, 4000]; // chờ trước mỗi lần thử nối lại (ms)
const CONNECT_TIMEOUT = 15_000;
const MAX_QUICK_DROPS = 3; // nối được rồi lại rớt ngay, không nghe được gì: thôi không thử nữa
const MAX_PENDING_CHUNKS = 80; // ~20 giây tiếng nói giữ lại trong lúc nối lại

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

async function fetchLiveToken(): Promise<LiveToken> {
  const res = await fetch('/api/speaking/token', { method: 'POST', headers: { ...geminiHeaders() } });
  const data = (await res.json().catch(() => ({}))) as Partial<LiveToken> & { error?: string };
  if (!res.ok || !data.token) throw new Error(data.error || 'Could not obtain a Live API session token.');
  return { token: data.token, models: data.models };
}

const ADVANCE_STAGE_TOOL = {
  name: 'advance_stage',
  description: 'Updates the learner UI to show the current IELTS Speaking part or cue card stage.',
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: { stage: { type: Type.STRING, enum: [...EXAM_STAGES] } },
    required: ['stage'],
  },
};

function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function base64ToInt16(b64: string): Int16Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

function downsampleTo16k(input: Float32Array, sampleRate: number): Int16Array {
  if (sampleRate === 16000) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = sampleRate / 16000;
  const len = Math.floor(input.length / ratio);
  const out = new Int16Array(len);
  for (let i = 0; i < len; i++) {
    const idx = Math.floor(i * ratio);
    const s = Math.max(-1, Math.min(1, input[idx]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function fileExtFor(mime: string): string {
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  return 'webm';
}

export default function SpeakingRoom({ topic, attemptId }: { topic: SpeakingTopic; attemptId?: string }) {
  const store = useStore();
  const router = useRouter();

  const existing = useMemo(
    () => (attemptId && store ? store.speakingAttempts?.find(a => a.id === attemptId) : undefined),
    [attemptId, store],
  );

  const [phase, setPhase] = useState<Phase>(attemptId ? 'review' : 'intro');
  const [pickedMode, setMode] = useState<SpeakingMode | null>(null);
  const sTier = store ? speakingTierOf(store) : 0;
  const mode: SpeakingMode = pickedMode ?? (sTier >= 2 ? 'full' : sTier === 1 ? 'part3' : 'part1');
  const [liveMode, setLiveMode] = useState<'extended' | 'standard'>('extended');
  const [stage, setStage] = useState<ExamStage>('part1');
  const [seconds, setSeconds] = useState(0);
  const [prepLeft, setPrepLeft] = useState(PREP_SECONDS);
  const [speakLeft, setSpeakLeft] = useState(LONG_TURN_SECONDS);
  const [notes, setNotes] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connErr, setConnErr] = useState('');
  const [line, setLine] = useState<Line>('ok');
  const [notice, setNotice] = useState('');
  const [interactionStatus, setInteractionStatus] = useState<string>('IDLE');
  const [micMuted, setMicMuted] = useState(false);
  const [micAvailable, setMicAvailable] = useState(true);
  const [turns, setTurns] = useState<SpeakingTurn[]>([]);
  const [longTurnDone, setLongTurnDone] = useState(false); // Part 2: đã sang câu hỏi phụ
  const [liveExaminerText, setLiveExaminerText] = useState('');
  const [liveCandidateText, setLiveCandidateText] = useState('');
  const [textInput, setTextInput] = useState('');
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(attemptId ?? null);
  // Mở một buổi nói cũ khác từ danh sách lịch sử (cùng trang, chỉ đổi ?attempt=)
  const [seenAttempt, setSeenAttempt] = useState(attemptId);
  if (attemptId !== seenAttempt) {
    setSeenAttempt(attemptId);
    if (attemptId) {
      setActiveAttemptId(attemptId);
      setPhase('review');
    }
  }
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [recordingExt, setRecordingExt] = useState('webm');
  const [recordingMissing, setRecordingMissing] = useState(false); // bản ghi không có trong trình duyệt này
  const [vocabToast, setVocabToast] = useState<string | null>(null);
  const [mistakeToast, setMistakeToast] = useState<string | null>(null);

  // Refs for Live API session & Web Audio
  const sessionRef = useRef<Session | null>(null);
  const micMutedRef = useRef(false);
  const stageRef = useRef<ExamStage>('part1');
  const turnsRef = useRef<SpeakingTurn[]>([]);
  const liveExaminerRef = useRef('');
  const liveCandidateRef = useRef('');
  const timelineRef = useRef<SpeakingTimelineMark[]>([]);
  const recordStartRef = useRef(0);
  const startedAtRef = useRef(0);
  const secondsRef = useRef(0);

  const captureCtxRef = useRef<AudioContext | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  // Full session recording: examiner audio (playback) + candidate mic, mixed into a single mono stream
  const mixDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const nextPlayTimeRef = useRef(0);
  const lastVoiceAtRef = useRef(0);

  // Nối lại giữa buổi thi (mỗi kết nối Live chỉ sống khoảng 10 phút, xem lib/examiner.ts)
  const genRef = useRef(0); // số thứ tự kết nối: sự kiện của kết nối cũ thì bỏ qua
  const reconnectingRef = useRef(false);
  const reconnectRef = useRef<() => Promise<void>>(async () => {});
  const heardRef = useRef(false); // kết nối hiện tại đã nhận được gì từ giám khảo chưa
  const quickDropsRef = useRef(0);
  const goAwayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingAudioRef = useRef<string[]>([]);
  const holdMicUntilRef = useRef(0);
  const speakStartRef = useRef(0); // lúc bắt đầu bài nói dài Part 2

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  // Only route mic to the recording when unmuted and not in Part 2 1-minute prep
  useEffect(() => {
    const g = micGainRef.current;
    if (g) g.gain.value = micMuted || stage === 'part2_prep' ? 0 : 1;
  }, [micMuted, stage]);

  const markTimeline = useCallback((event: SpeakingTimelineMark['event']) => {
    if (!recordStartRef.current) return;
    const t = Math.max(0, Math.round((Date.now() - recordStartRef.current) / 100) / 10);
    timelineRef.current = [...timelineRef.current, { t, event }];
  }, []);

  const applyStage = useCallback(
    (next: ExamStage) => {
      if (stageRef.current === next) return;
      stageRef.current = next;
      setStage(next);
      if (next === 'part2_speak') speakStartRef.current = Date.now();
      markTimeline(next);
    },
    [markTimeline],
  );

  const currentAttempt: SpeakingAttempt | undefined = useMemo(() => {
    if (!store) return undefined;
    const id = activeAttemptId ?? attemptId;
    return id ? store.speakingAttempts?.find(a => a.id === id) : undefined;
  }, [store, activeAttemptId, attemptId]);
  const history = useMemo(() => (store ? speakingHistory(store, topic.id) : []), [store, topic.id]);

  // Load recording audio when reviewing
  useEffect(() => {
    const id = activeAttemptId ?? attemptId;
    if (phase !== 'review' || !id) return;
    let url: string | null = null;
    void getAudioBlob(id).then(blob => {
      if (blob) {
        url = URL.createObjectURL(blob);
        setRecordingUrl(url);
        setRecordingExt(fileExtFor(blob.type || 'audio/webm'));
      } else {
        setRecordingMissing(true);
      }
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
      setRecordingUrl(null);
      setRecordingMissing(false);
    };
  }, [phase, activeAttemptId, attemptId]);

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore if source already stopped
      }
    }
    activeSourcesRef.current = [];
    if (playbackCtxRef.current) nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
  }, []);

  const schedulePcmPlayback = useCallback((b64: string) => {
    const ctx = playbackCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const pcm = base64ToInt16(b64);
    if (!pcm.length) return;
    const buf = ctx.createBuffer(1, pcm.length, 24000);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x8000;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    if (mixDestRef.current) src.connect(mixDestRef.current);
    const startAt = Math.max(ctx.currentTime + 0.02, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + buf.duration;
    activeSourcesRef.current.push(src);
    src.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter(s => s !== src);
    };
  }, []);

  const flushPartialTurns = useCallback((who: 'examiner' | 'candidate' | 'both') => {
    const part = stageToPart(stageRef.current);
    if ((who === 'candidate' || who === 'both') && liveCandidateRef.current.trim()) {
      const next: SpeakingTurn = { role: 'candidate', text: liveCandidateRef.current.trim(), part, at: Date.now() };
      turnsRef.current = [...turnsRef.current, next];
      liveCandidateRef.current = '';
      setLiveCandidateText('');
      setTurns([...turnsRef.current]);
    }
    if ((who === 'examiner' || who === 'both') && liveExaminerRef.current.trim()) {
      const next: SpeakingTurn = { role: 'examiner', text: liveExaminerRef.current.trim(), part, at: Date.now() };
      turnsRef.current = [...turnsRef.current, next];
      liveExaminerRef.current = '';
      setLiveExaminerText('');
      setTurns([...turnsRef.current]);
    }
  }, []);

  const cleanupMediaAndSocket = useCallback(async (): Promise<Blob | null> => {
    genRef.current++; // từ đây mọi sự kiện của kết nối cũ, kể cả lượt đang nối lại, đều bị bỏ qua
    reconnectingRef.current = false;
    if (goAwayTimerRef.current) clearInterval(goAwayTimerRef.current);
    goAwayTimerRef.current = null;
    pendingAudioRef.current = [];
    stopPlaybackQueue();
    try {
      sessionRef.current?.close();
    } catch {
      // Ignore
    }
    sessionRef.current = null;

    let recordedBlob: Blob | null = null;
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      recordedBlob = await new Promise<Blob | null>(resolve => {
        rec.onstop = () => {
          const b = audioChunksRef.current.length ? new Blob(audioChunksRef.current, { type: rec.mimeType || 'audio/webm' }) : null;
          resolve(b);
        };
        rec.stop();
      });
    }
    recorderRef.current = null;
    mixDestRef.current = null;
    micGainRef.current = null;

    mediaStreamRef.current?.getTracks().forEach(t => t.stop());
    mediaStreamRef.current = null;

    if (captureCtxRef.current && captureCtxRef.current.state !== 'closed') {
      await captureCtxRef.current.close().catch(() => {});
    }
    captureCtxRef.current = null;

    if (playbackCtxRef.current && playbackCtxRef.current.state !== 'closed') {
      await playbackCtxRef.current.close().catch(() => {});
    }
    playbackCtxRef.current = null;

    return recordedBlob;
  }, [stopPlaybackQueue]);

  useEffect(() => {
    return () => {
      void cleanupMediaAndSocket();
    };
  }, [cleanupMediaAndSocket]);

  // Total session timer
  useEffect(() => {
    if (phase !== 'live') return;
    const id = setInterval(() => {
      secondsRef.current += 1;
      setSeconds(secondsRef.current);
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  // Phút học trong ngày: giám khảo hoặc người học đang nói thì tính là đang học dù không chạm vào máy.
  // Buổi nói bị bỏ quên (không ai nói gì) thì ngừng đếm như mọi phòng khác.
  const inConversation = useCallback(
    () => activeSourcesRef.current.length > 0 || Date.now() - lastVoiceAtRef.current < 2000,
    [],
  );
  useStudyTimer(phase === 'live', logSeconds, inConversation);

  // Đang thi mà lỡ đóng tab thì mất cả bản ghi: hỏi lại trước khi rời trang
  useEffect(() => {
    if (phase !== 'live') return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [phase]);

  const startPart2Speaking = useCallback(() => {
    applyStage('part2_speak');
    sessionRef.current?.sendRealtimeInput({
      text: 'The 1 minute preparation time has ended. I am ready to begin my 2-minute Part 2 talk now. Please listen until I finish.',
    });
  }, [applyStage]);

  /** Hết 2 phút: giám khảo thật sẽ ngắt lời. Ngừng gửi micro vài giây để model chốt lượt nói rồi mới đáp (bản ghi âm vẫn chạy). */
  const stopLongTurn = useCallback(() => {
    holdMicUntilRef.current = Date.now() + 4000;
    flushPartialTurns('candidate');
    sessionRef.current?.sendRealtimeInput({ audioStreamEnd: true });
    sessionRef.current?.sendRealtimeInput({ text: 'The two minutes are up. Please say "Thank you." to stop me and ask the follow-up question.' });
  }, [flushPartialTurns]);

  // Part 2: 1 phút chuẩn bị rồi 2 phút nói. Không trừ giờ lúc giám khảo đang đọc đề hay đang mời nói.
  useEffect(() => {
    if (phase !== 'live' || (stage !== 'part2_prep' && stage !== 'part2_speak')) return;
    const prep = stage === 'part2_prep';
    let left = prep ? PREP_SECONDS : LONG_TURN_SECONDS;
    const id = setInterval(() => {
      if (left <= 0 || activeSourcesRef.current.length > 0) return;
      if (!prep && longTurnOver(turnsRef.current, speakStartRef.current)) {
        setLongTurnDone(true);
        clearInterval(id);
        return;
      }
      left--;
      (prep ? setPrepLeft : setSpeakLeft)(left);
      if (left > 0) return;
      if (prep) startPart2Speaking();
      else stopLongTurn();
    }, 1000);
    return () => clearInterval(id);
  }, [phase, stage, startPart2Speaking, stopLongTurn]);

  /** Gửi JSON Gemini trả về lên máy chủ để kiểm tra (đủ điểm, đúng buổi nói) và tính band. */
  const gradeFromGemini = useCallback(
    async (attempt: SpeakingAttempt, rawJson: string) => {
      const res = await fetch('/api/speaking/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicId: topic.id,
          attemptId: attempt.id,
          mode: attempt.mode,
          parts: attempt.parts,
          seconds: attempt.seconds,
          recordingKind: attempt.recordingKind ?? 'candidate',
          timeline: attempt.timeline ?? [],
          typedAnswers: attempt.transcript.filter(t => t.role === 'candidate' && t.typed).length,
          manualJson: rawJson,
        }),
      });
      const data = await readGradeResponse<{ feedback?: SpeakingFeedback; error?: string }>(res, 'Could not read this result.');
      updateSpeakingAttempt(attempt.id, a => {
        a.feedback = data.feedback;
      });
    },
    [topic.id],
  );

  /** Chấm bằng một nút: gửi bản ghi lên máy chủ để Gemini nghe. */
  const gradeAutomatically = useCallback(
    async (attempt: SpeakingAttempt) => {
      const audio = await getAudioBlob(attempt.id);
      if (!audio) throw new Error('The recording of this session is not in this browser, so it cannot be graded here.');
      const form = new FormData();
      form.append('meta', JSON.stringify({ topicId: topic.id, ...speakingSession(attempt) }));
      form.append('audio', audio);
      const res = await fetch('/api/speaking/grade', { method: 'POST', headers: geminiHeaders(), body: form });
      const data = await readGradeResponse<{ feedback?: SpeakingFeedback; error?: string }>(res, 'Automatic grading failed. Your session is saved.');
      updateSpeakingAttempt(attempt.id, a => {
        a.feedback = data.feedback;
      });
    },
    [topic.id],
  );

  const finishSession = useCallback(async () => {
    flushPartialTurns('both');
    if (timelineRef.current.at(-1)?.event !== 'finished') markTimeline('finished');
    const spoke = lastVoiceAtRef.current > 0 || turnsRef.current.some(t => t.role === 'candidate');
    const recordedBlob = await cleanupMediaAndSocket();
    if (!spoke) {
      // Mở phòng rồi thoát, chưa nói câu nào: không tính là một buổi nói
      setPhase('intro');
      setNotice('You ended the session before saying anything, so it wasn’t saved.');
      return;
    }
    const id = `s${Date.now().toString(36)}`;
    if (recordedBlob && recordedBlob.size > 0) {
      await saveAudioBlob(id, recordedBlob);
    }
    const attempt: SpeakingAttempt = {
      id,
      topicId: topic.id,
      mode,
      parts: partsForMode(mode),
      startedAt: startedAtRef.current || Date.now(),
      finishedAt: Date.now(),
      seconds: secondsRef.current,
      transcript: turnsRef.current,
      notes: notes.trim() || undefined,
      hasRecording: !!(recordedBlob && recordedBlob.size > 0),
      recordingKind: recordedBlob && recordedBlob.size > 0 ? 'conversation' : undefined,
      timeline: timelineRef.current,
    };
    recordSpeakingAttempt(attempt);
    setActiveAttemptId(id);
    setPhase('review');
    router.replace(`/speaking/${topic.id}?attempt=${id}`, { scroll: false });
  }, [flushPartialTurns, markTimeline, cleanupMediaAndSocket, topic.id, mode, notes, router]);

  /** Mở một kết nối Live. `resume`: vào lại buổi thi đang dở, giám khảo được chép lại phần đã nói. */
  const connectLive = async ({ token, models }: LiveToken, resume: boolean): Promise<Session> => {
    const gen = ++genRef.current;
    let live = false; // đã nối xong chưa; hỏng trước đó thì connect() tự báo lỗi
    heardRef.current = false;
    const isExtended = liveMode === 'extended';
    const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: 'v1alpha' } });
    const opening = ai.live.connect({
      model: models?.[liveMode] ?? (isExtended ? 'gemini-3.8-live-extended-thinking' : 'gemini-3.8-live'),
      config: {
        responseModalities: [Modality.AUDIO],
        ...(isExtended ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        contextWindowCompression: { slidingWindow: {} },
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [{ text: examinerPrompt(topic, mode, resume ? { stage: stageRef.current, turns: turnsRef.current } : undefined) }],
        },
        tools: [{ functionDeclarations: [ADVANCE_STAGE_TOOL] }],
      },
      callbacks: {
        onmessage: (msg: LiveServerMessage) => {
          if (gen === genRef.current) handleMessage(msg);
        },
        onclose: (e: CloseEvent) => {
          if (gen === genRef.current && live) handleDrop(e.reason);
        },
      },
    });
    // Nối xong quá muộn (đã bỏ cuộc hoặc đã kết thúc buổi nói) thì đóng luôn
    void opening.then(
      s => {
        if (gen !== genRef.current) s.close();
      },
      () => {},
    );
    const timeout = sleep(CONNECT_TIMEOUT).then(() => {
      if (gen === genRef.current && !live) genRef.current++;
      throw new Error('The examiner took too long to answer. Check your internet connection and try again.');
    });
    const session = await Promise.race([opening, timeout]);
    if (gen !== genRef.current) throw new Error('cancelled');
    live = true;
    sessionRef.current = session;
    return session;
  };

  const handleMessage = (msg: LiveServerMessage) => {
    const rawStatus = (msg as unknown as { interactionStatus?: string }).interactionStatus;
    if (rawStatus) setInteractionStatus(rawStatus);

    if (msg.goAway) scheduleHandover(goAwayMs(msg.goAway.timeLeft));

    if (msg.toolCall?.functionCalls) {
      const responses = msg.toolCall.functionCalls.map(fc => {
        const next = fc.args?.stage as ExamStage | undefined;
        if (fc.name === 'advance_stage' && next && EXAM_STAGES.includes(next)) applyStage(next);
        return { id: fc.id, name: fc.name, response: { result: 'ok', scheduling: FunctionResponseScheduling.SILENT } };
      });
      sessionRef.current?.sendToolResponse({ functionResponses: responses });
    }

    const sc = msg.serverContent;
    if (!sc) return;
    heardRef.current = true;
    quickDropsRef.current = 0;

    if (sc.interrupted) {
      stopPlaybackQueue();
    }

    if (sc.inputTranscription?.text) {
      liveCandidateRef.current += sc.inputTranscription.text;
      setLiveCandidateText(liveCandidateRef.current);
    }

    if (sc.outputTranscription?.text) {
      // Finalize the previous candidate turn when the examiner starts speaking
      if (liveCandidateRef.current.trim()) flushPartialTurns('candidate');
      liveExaminerRef.current += sc.outputTranscription.text;
      setLiveExaminerText(liveExaminerRef.current);
    }

    if (sc.modelTurn?.parts) {
      for (const part of sc.modelTurn.parts) {
        if (part.inlineData?.data) schedulePcmPlayback(part.inlineData.data);
      }
    }

    if (sc.turnComplete) {
      flushPartialTurns('both');
    }
  };

  /** Máy chủ báo sắp đóng kết nối: chờ lúc giám khảo ngừng nói rồi nối lại, chậm nhất là ngay trước khi bị cắt. */
  const scheduleHandover = (leftMs: number) => {
    if (goAwayTimerRef.current) return;
    const deadline = Date.now() + Math.max(0, leftMs - 5000);
    goAwayTimerRef.current = setInterval(() => {
      const examinerBusy = activeSourcesRef.current.length > 0 || !!liveExaminerRef.current.trim();
      if (examinerBusy && Date.now() < deadline) return;
      void reconnectRef.current();
    }, 500);
  };

  const handleDrop = (reason?: string) => {
    if (!heardRef.current) quickDropsRef.current++;
    if (stageRef.current === 'finished') {
      sessionRef.current = null; // thi xong rồi thì không cần nối lại
      return;
    }
    if (quickDropsRef.current >= MAX_QUICK_DROPS) {
      genRef.current++;
      sessionRef.current = null;
      if (goAwayTimerRef.current) clearInterval(goAwayTimerRef.current);
      goAwayTimerRef.current = null;
      setConnErr(reason || '');
      setLine('lost');
      return;
    }
    void reconnectRef.current();
  };

  const reconnect = async () => {
    if (reconnectingRef.current || phase !== 'live') return;
    reconnectingRef.current = true;
    if (goAwayTimerRef.current) clearInterval(goAwayTimerRef.current);
    goAwayTimerRef.current = null;
    setConnErr('');
    setLine('reconnecting');
    genRef.current++;
    try {
      sessionRef.current?.close();
    } catch {
      // Đã đóng sẵn
    }
    sessionRef.current = null;
    // Giám khảo đang nói dở thì câu hỏi bị cụt: bỏ phần còn lại, lát nữa nhờ hỏi lại
    const examinerCut = !!liveExaminerRef.current.trim();
    if (examinerCut) {
      stopPlaybackQueue();
      flushPartialTurns('examiner');
    }

    let lastError = '';
    for (const wait of RETRY_WAITS) {
      await sleep(wait);
      if (!reconnectingRef.current) return; // buổi nói đã kết thúc trong lúc chờ
      try {
        const session = await connectLive(await fetchLiveToken(), true);
        reconnectingRef.current = false;
        const cue = resumeCue({
          stage: stageRef.current,
          turns: turnsRef.current,
          examinerCut,
          candidateTalking: !!liveCandidateRef.current.trim() || pendingAudioRef.current.length > 0,
          mode,
        });
        if (cue) session.sendRealtimeInput({ text: cue });
        for (const data of pendingAudioRef.current) session.sendRealtimeInput({ audio: { data, mimeType: 'audio/pcm;rate=16000' } });
        pendingAudioRef.current = [];
        setLine('ok');
        return;
      } catch (err) {
        if (!reconnectingRef.current) return;
        lastError = err instanceof Error ? err.message : '';
      }
    }
    reconnectingRef.current = false;
    pendingAudioRef.current = [];
    setConnErr(lastError);
    setLine('lost');
  };
  // Sự kiện của kết nối cũ luôn gọi bản mới nhất của hàm này
  useEffect(() => {
    reconnectRef.current = reconnect;
  });

  const startLiveSession = async () => {
    setConnecting(true);
    setConnErr('');
    setNotice('');
    setLine('ok');
    turnsRef.current = [];
    timelineRef.current = [];
    recordStartRef.current = 0;
    liveExaminerRef.current = '';
    liveCandidateRef.current = '';
    lastVoiceAtRef.current = 0;
    holdMicUntilRef.current = 0;
    quickDropsRef.current = 0;
    micMutedRef.current = false;
    setMicMuted(false);
    setNotes('');
    setTurns([]);
    setLiveExaminerText('');
    setLiveCandidateText('');
    secondsRef.current = 0;
    setSeconds(0);
    setPrepLeft(PREP_SECONDS);
    setSpeakLeft(LONG_TURN_SECONDS);
    setLongTurnDone(false);
    startedAtRef.current = Date.now();
    const initStage = initialStageForMode(mode);
    setStage(initStage);
    stageRef.current = initStage;

    try {
      // 1. Fetch Ephemeral Token from server
      const token = await fetchLiveToken();

      // 2. Open Web Audio (device default sample rate to mix with mic) & Microphone.
      // Examiner audio (24kHz PCM) is resampled automatically by the browser on playback.
      const playCtx = new AudioContext();
      playbackCtxRef.current = playCtx;
      nextPlayTimeRef.current = playCtx.currentTime;

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        mediaStreamRef.current = stream;
        setMicAvailable(true);

        // Record the FULL conversation: candidate mic + examiner voice, mixed to mono for audio grading
        const mixDest = playCtx.createMediaStreamDestination();
        mixDest.channelCount = 1;
        mixDest.channelCountMode = 'explicit';
        const micGain = playCtx.createGain();
        micGain.gain.value = initStage === 'part2_prep' ? 0 : 1;
        playCtx.createMediaStreamSource(stream).connect(micGain);
        micGain.connect(mixDest);
        mixDestRef.current = mixDest;
        micGainRef.current = micGain;

        audioChunksRef.current = [];
        const mimeType = pickRecorderMime();
        const recorder = new MediaRecorder(mixDest.stream, {
          ...(mimeType ? { mimeType } : {}),
          // 24 kbps Opus vẫn rõ giọng nói (Gemini tự hạ audio xuống ~16 kbps khi nghe), mà buổi nói
          // dài tới ~25 phút vẫn lọt giới hạn 4,5 MB mỗi yêu cầu của Vercel (32 kbps chỉ ~18 phút).
          audioBitsPerSecond: 24000,
        });
        recorder.ondataavailable = ev => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.start(1000);
        recorderRef.current = recorder;
        recordStartRef.current = Date.now();
        timelineRef.current = [{ t: 0, event: initStage }];
      } catch {
        setMicAvailable(false);
        setMicMuted(true);
      }

      // 3. Connect to the Examiner (Gemini Live)
      const session = await connectLive(token, false);
      setConnecting(false);
      setPhase('live');

      // 4. Stream 16kHz PCM mic audio to Live API (gate silence & pause while Examiner speaks to save tokens)
      if (stream) {
        const capCtx = new AudioContext({ sampleRate: 16000 });
        captureCtxRef.current = capCtx;
        const source = capCtx.createMediaStreamSource(stream);
        const processor = capCtx.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = ev => {
          if (micMutedRef.current || stageRef.current === 'part2_prep' || Date.now() < holdMicUntilRef.current) return;
          // Do not send audio while Examiner is speaking (saves tokens & avoids false interruptions)
          if (activeSourcesRef.current.length > 0) return;

          const floatData = ev.inputBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 0; i < floatData.length; i++) sum += floatData[i] * floatData[i];
          const rms = Math.sqrt(sum / floatData.length);
          const now = Date.now();
          if (rms > 0.012) {
            lastVoiceAtRef.current = now;
          } else if (now - lastVoiceAtRef.current > 1200) {
            return; // Over 1.2s of silence -> skip streaming silence to API
          }

          const data = int16ToBase64(downsampleTo16k(floatData, capCtx.sampleRate));
          if (sessionRef.current) {
            sessionRef.current.sendRealtimeInput({ audio: { data, mimeType: 'audio/pcm;rate=16000' } });
          } else if (reconnectingRef.current) {
            // Đang nối lại: giữ tiếng nói để gửi bù
            pendingAudioRef.current = [...pendingAudioRef.current, data].slice(-MAX_PENDING_CHUNKS);
          }
        };
        source.connect(processor);
        processor.connect(capCtx.destination);
      }

      // 5. Trigger the Examiner's opening greeting
      session.sendRealtimeInput({ text: openingCue(mode) });
    } catch (err) {
      await cleanupMediaAndSocket();
      setConnecting(false);
      setPhase('intro');
      setConnErr(err instanceof Error ? err.message : 'Unable to start the Speaking session.');
    }
  };

  /** Người học bấm "Try again" sau khi máy đã thôi tự nối lại. */
  const retryNow = () => {
    quickDropsRef.current = 0;
    void reconnect();
  };

  const endTurnNow = () => {
    flushPartialTurns('candidate');
    sessionRef.current?.sendRealtimeInput({ audioStreamEnd: true });
  };

  const sendTypedTurn = (e: React.FormEvent) => {
    e.preventDefault();
    const val = textInput.trim();
    if (!val || !sessionRef.current) return;
    const part = stageToPart(stage);
    const next: SpeakingTurn = { role: 'candidate', text: val, part, at: Date.now(), typed: true };
    turnsRef.current = [...turnsRef.current, next];
    setTurns([...turnsRef.current]);
    setTextInput('');
    sessionRef.current.sendRealtimeInput({ text: val });
  };

  const toggleMic = () => {
    const next = !micMutedRef.current;
    micMutedRef.current = next;
    setMicMuted(next);
    markTimeline(next ? 'mic_muted' : 'mic_unmuted');
  };

  if (!store) return <MascotLoading character="seal" label="Seal is adjusting the mic…" />;

  // ---------- Intro Screen ----------
  if (phase === 'intro') {
    const modes: { k: SpeakingMode; name: string; desc: string }[] = [
      { k: 'part1', name: 'Part 1 Only (~4 min)', desc: `Short interview questions on ${topic.part1.topic}. Great for a daily warm-up.` },
      { k: 'part2', name: 'Part 2 Only (Cue Card 1m + 2m)', desc: '1 minute to jot down notes + 2 minutes of continuous speaking on the cue card.' },
      { k: 'part3', name: 'Part 3 Only (~5 min)', desc: `In-depth discussion on ${topic.part3.theme}.` },
      { k: 'full', name: 'Full 3-Part Mock Test (11–14 min)', desc: 'Continuous interview from Part 1 → Part 2 → Part 3 just like the real exam.' },
    ];
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper p-4">
        <div className="w-full max-w-2xl">
          <Link href="/speaking" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
            <ArrowLeft size={15} /> Speaking Topic Bank
          </Link>
          <div className="card mt-4 p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow text-ember">Speaking Live Examiner · Gemini 3.8 Live Extended Thinking</p>
                <h1 className="mt-1.5 font-serif text-[26px] leading-tight font-semibold">{topic.title}</h1>
                <p className="mt-1 text-sm text-ink-2">{topic.themeVi}</p>
              </div>
              <SealMascot pose="speaking" size={68} className="hidden sm:block" />
            </div>

            <div className="mt-4 rounded-xl border border-line bg-paper/70 p-4 text-sm">
              <p className="font-semibold text-ink">Part 2 Cue Card in this topic:</p>
              <p className="mt-1 font-serif text-[15px] italic text-ink-2">“{topic.part2.cueCardTitle}”</p>
            </div>

            <div className="mt-5 grid gap-2">
              {modes.map(m => (
                <button
                  key={m.k}
                  onClick={() => setMode(m.k)}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    mode === m.k ? 'border-ink bg-ink text-paper' : 'border-line-strong bg-surface hover:bg-sunk'
                  }`}
                >
                  <div className="text-sm font-semibold">{m.name}</div>
                  <div className={`mt-0.5 text-xs ${mode === m.k ? 'text-paper/75' : 'text-muted'}`}>{m.desc}</div>
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper/60 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-ink-2">Examiner Model:</span>
              <div className="inline-flex rounded-lg border border-line-strong bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setLiveMode('extended')}
                  className={`rounded-md px-2.5 py-1 font-medium ${liveMode === 'extended' ? 'bg-ink text-paper' : 'text-ink-2'}`}
                >
                  3.8 Extended Thinking
                </button>
                <button
                  type="button"
                  onClick={() => setLiveMode('standard')}
                  className={`rounded-md px-2.5 py-1 font-medium ${liveMode === 'standard' ? 'bg-ink text-paper' : 'text-ink-2'}`}
                >
                  3.8 Live (Faster &amp; lighter)
                </button>
              </div>
            </div>

            {/* Thi thử thì không cho xem trước, như phòng thi thật */}
            {mode !== 'full' && (
              <div className="mt-4">
                <TopicPrep topic={topic} mode={mode} />
              </div>
            )}

            {notice && <p className="mt-4 rounded-lg bg-sunk p-3 text-sm text-ink-2">{notice}</p>}

            {connErr && (
              <div className="mt-4 rounded-lg border border-bad/40 bg-bad-soft/60 p-3 text-sm text-bad">
                {connErr} —{' '}
                <Link href="/journal" className="font-semibold underline">
                  Check API Key
                </Link>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button className="btn-primary px-6 py-2.5" disabled={connecting} onClick={() => void startLiveSession()}>
                {connecting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Connecting to Examiner…
                  </>
                ) : (
                  <>
                    <Mic size={16} /> Start Interview
                  </>
                )}
              </button>
              <span className="text-xs text-muted">
                Headphones recommended. The full session is recorded so Gemini can grade it afterwards — typed answers are for practice only and are not graded.
              </span>
            </div>

            {history.length > 0 && (
              <div className="mt-6 border-t border-line pt-5">
                <p className="eyebrow mb-2">Your past sessions on this topic ({history.length})</p>
                <AttemptHistoryList items={history} />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------- Live Exam Room ----------
  if (phase === 'live') {
    const stageLabel =
      stage === 'part1'
        ? 'Part 1 · Short Interview'
        : stage === 'part2_prep'
          ? 'Part 2 · 1-Minute Prep'
          : stage === 'part2_speak'
            ? 'Part 2 · 2-Minute Long Turn'
            : stage === 'part3'
              ? 'Part 3 · In-Depth Discussion'
              : 'Completed';
    const finished = stage === 'finished';
    const online = line === 'ok' && !finished;
    const talkDone = stage === 'part2_speak' && (speakLeft === 0 || longTurnDone);
    const status =
      line === 'reconnecting'
        ? { text: 'Reconnecting…', cls: 'bg-mark text-ink' }
        : line === 'lost'
          ? { text: 'Connection lost', cls: 'bg-bad-soft text-bad' }
          : finished
            ? { text: 'Test finished', cls: 'bg-sunk text-ink-2' }
            : interactionStatus === 'IN_PROGRESS'
              ? { text: 'Thinking / speaking…', cls: 'bg-accent-soft text-accent-2' }
              : { text: 'Listening to you', cls: 'bg-good-soft text-good' };

    return (
      <div className="flex h-dvh flex-col bg-paper">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-block size-2.5 animate-pulse rounded-full bg-ember" />
            <div>
              <div className="text-sm font-semibold">{topic.title}</div>
              <div className="text-xs text-muted">{stageLabel}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="num flex items-center gap-1 rounded-md bg-sunk px-2.5 py-1 text-xs font-semibold text-ink">
              <Clock size={13} /> {fmtClock(seconds)}
            </span>
            <button className="btn-ghost border-bad/40 text-bad hover:bg-bad-soft" onClick={() => void finishSession()}>
              <PhoneOff size={15} /> Finish &amp; Grade
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_1.15fr]">
          {/* Left column: Examiner + Part 2 Cue Card + Mic Controls */}
          <div className="scroll-thin flex flex-col justify-between gap-5 overflow-y-auto border-b border-line bg-surface p-5 lg:border-r lg:border-b-0 sm:p-7">
            <div className="space-y-5">
              <div className="card flex items-center gap-4 bg-paper/70 p-4">
                <SealMascot pose="speaking" size={70} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="eyebrow text-accent">IELTS Examiner</span>
                    <span role="status" className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.cls}`}>
                      {status.text}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-2">
                    {liveMode === 'extended' ? 'Gemini 3.8 Live Extended Thinking' : 'Gemini 3.8 Live'} · Press “Done answering” after finishing a response if you want the Examiner to continue immediately.
                  </p>
                </div>
              </div>

              {line === 'reconnecting' && (
                <p className="rounded-lg bg-mark/60 p-3 text-sm text-ink">
                  The line to the Examiner dropped. Reconnecting — you can keep talking, your recording is still running.
                </p>
              )}
              {line === 'lost' && (
                <div role="alert" className="rounded-xl border border-bad/40 bg-bad-soft/60 p-4 text-sm">
                  <p className="font-semibold text-bad">The Examiner is disconnected</p>
                  <p className="mt-1 text-ink-2">
                    {connErr ? `${connErr} ` : ''}Everything you have said so far is still here. Try again to carry on from the same question, or finish now and grade what you have.
                  </p>
                  <button className="btn-primary mt-3" onClick={retryNow}>
                    Try again
                  </button>
                </div>
              )}
              {finished && (
                <div className="rounded-xl border border-good/40 bg-good-soft/60 p-4 text-sm">
                  <p className="font-semibold text-good">That’s the end of the test</p>
                  <p className="mt-1 text-ink-2">Finish the session to save your recording and get it graded.</p>
                  <button className="btn-primary mt-3" onClick={() => void finishSession()}>
                    Finish &amp; Grade
                  </button>
                </div>
              )}

              {(stage === 'part2_prep' || stage === 'part2_speak' || mode === 'part2') && (
                <div className="card border-accent/40 bg-paper p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow text-accent">Part 2 Cue Card</span>
                    {stage === 'part2_prep' ? (
                      <span className="num rounded bg-ember-soft px-2 py-0.5 text-xs font-bold text-ember">
                        Prep: {fmtClock(prepLeft)}
                      </span>
                    ) : stage !== 'part2_speak' ? null : talkDone ? (
                      <span className="rounded bg-sunk px-2 py-0.5 text-xs font-bold text-ink-2">Follow-up question</span>
                    ) : (
                      <span className="num rounded bg-good-soft px-2 py-0.5 text-xs font-bold text-good">
                        Speak: {fmtClock(speakLeft)}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 font-serif text-[18px] font-semibold">{topic.part2.cueCardTitle}</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-2">
                    {topic.part2.bullets.map(b => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                  {(stage === 'part2_prep' || stage === 'part2_speak') && (
                    <div className="mt-4 space-y-2 border-t border-line pt-3">
                      <p className="text-xs font-semibold text-ink-2">
                        {stage === 'part2_prep' ? 'Keyword Scratchpad (1 minute):' : 'Your notes:'}
                      </p>
                      <textarea
                        className="field min-h-24 text-sm"
                        placeholder="Jot down 10–15 keywords across 4 beats (Intro → Context → Main Event → Reflection)…"
                        value={notes}
                        onChange={e => setNotes(e.target.value)}
                      />
                      {stage === 'part2_prep' && (
                        <button className="btn-primary w-full" onClick={startPart2Speaking} disabled={!online}>
                          Start Part 2 Talk Now
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {micAvailable && (
                  <button
                    onClick={toggleMic}
                    className={`btn-ghost ${micMuted ? 'border-bad/40 text-bad' : 'border-good/40 text-good'}`}
                  >
                    {micMuted ? <MicOff size={16} /> : <Mic size={16} />}
                    {micMuted ? 'Mic muted' : 'Mic active'}
                  </button>
                )}
                <button className="btn-primary flex-1" onClick={endTurnNow} disabled={!online || stage === 'part2_prep'}>
                  <Volume2 size={16} /> Done answering this question
                </button>
              </div>
              <form onSubmit={sendTypedTurn} className="flex gap-2">
                <input
                  className="field text-sm"
                  placeholder="Or type an English reply if you cannot use your mic right now…"
                  value={textInput}
                  onChange={e => setTextInput(e.target.value)}
                />
                <button type="submit" className="btn-ghost px-3" disabled={!textInput.trim() || !online} aria-label="Send">
                  <Send size={15} />
                </button>
              </form>
            </div>
          </div>

          {/* Right column: Live Transcript */}
          <div className="scroll-thin flex flex-col overflow-y-auto p-5 sm:p-7">
            <p className="eyebrow mb-3">Live Transcript</p>
            <div className="space-y-3">
              {turns.map((t, i) => (
                <div
                  key={i}
                  className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    t.role === 'examiner' ? 'border border-line bg-surface' : 'ml-6 bg-accent-soft/70 text-ink'
                  }`}
                >
                  <div className="mb-1 text-[11px] font-bold tracking-wider text-muted uppercase">
                    {t.role === 'examiner' ? `Examiner · Part ${t.part}` : `You · Part ${t.part}`}
                  </div>
                  <p className="font-serif text-[15.5px]">{t.text}</p>
                </div>
              ))}
              {liveCandidateText && (
                <div className="ml-6 rounded-xl bg-accent-soft/40 px-4 py-3 text-sm italic">
                  <div className="mb-1 text-[11px] font-bold text-muted uppercase">You (speaking)…</div>
                  <p className="font-serif">{liveCandidateText}</p>
                </div>
              )}
              {liveExaminerText && (
                <div className="rounded-xl border border-line bg-surface px-4 py-3 text-sm">
                  <div className="mb-1 text-[11px] font-bold text-accent uppercase">Examiner…</div>
                  <p className="font-serif">{liveExaminerText}</p>
                </div>
              )}
              {!turns.length && !liveExaminerText && !liveCandidateText && (
                <p className="text-sm text-muted">The Examiner is starting the interview… Turn on your speakers and get ready to respond.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Review & Grading Screen ----------
  const attempt = currentAttempt ?? existing;
  if (!attempt) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6 text-center text-muted">
        <div>
          <p>This Speaking session could not be found.</p>
          <Link href="/speaking" className="btn-ghost mt-4">
            Back to Speaking Bank
          </Link>
        </div>
      </div>
    );
  }

  const fb = attempt.feedback;
  const followUp = fb ? followUpTopic(store, topic, attempt) : null;

  const jumpTo = (sec: number) => {
    const el = audioElRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, sec - 1);
    void el.play().catch(() => {});
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const saveVocab = () => {
    if (!fb) return;
    let n = 0;
    for (const v of fb.suggestedVocab) {
      if (!hasWord(store, v.word)) {
        if (addWord({ word: v.word, vi: v.vi, pos: v.pos, context: v.context, source: `Speaking · ${topic.title}` })) n++;
      }
    }
    updateSpeakingAttempt(attempt.id, a => {
      a.addedVocab = true;
    });
    setVocabToast(n > 0 ? `Added ${n} natural speaking phrases to your SRS deck.` : 'All of these phrases are already in your deck.');
  };

  const saveMistakes = () => {
    if (!fb) return;
    const n = addGrammarMistakes(
      fb.utteranceFixes.map(f => ({
        sourceId: attempt.id,
        skill: 'speaking' as const,
        original: f.original,
        improved: f.improved,
        criterion: f.criterion,
        reasonVi: f.reasonVi,
        errorPattern: f.errorPattern,
      })),
    );
    updateSpeakingAttempt(attempt.id, a => {
      a.addedMistakes = true;
    });
    setMistakeToast(n > 0 ? `Saved ${n} utterance fixes to your Mistake Log (review in 1–3–7 days).` : 'These utterances are already in your Mistake Log.');
  };

  return (
    <div className="min-h-dvh bg-paper pb-16">
      <header className="flex h-14 items-center gap-3 border-b border-line bg-surface px-4 sm:px-6">
        <Link href="/speaking" className="btn-quiet" aria-label="Back">
          <ArrowLeft size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{topic.title}</div>
          <div className="text-xs text-muted">
            Speaking Session Review · {fmtDuration(attempt.seconds)} · Session ID:{' '}
            <code className="rounded bg-sunk px-1 py-0.5">{attempt.id}</code>
          </div>
        </div>
        <AttemptHistoryButton items={history} currentId={attempt.id} />
        <Link href={`/speaking/${topic.id}`} className="btn-ghost" onClick={() => setPhase('intro')}>
          Practice topic again
        </Link>
      </header>

      <div className="mx-auto mt-6 grid max-w-6xl gap-6 px-4 lg:grid-cols-[0.95fr_1.15fr] sm:px-6">
        {/* Left column: Audio Recording + Conversation Transcript */}
        <aside className="space-y-4">
          {recordingUrl && (
            <div className="card p-4">
              <p className="eyebrow mb-2 text-ember">
                {attempt.recordingKind === 'conversation' ? 'Full Session Recording (Examiner + You)' : 'Your Voice Recording'}
              </p>
              <audio ref={audioElRef} controls src={recordingUrl} className="w-full" />
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <a
                  href={recordingUrl}
                  download={`speaking-${attempt.id}.${recordingExt}`}
                  className="btn-ghost px-3 py-1.5 text-xs"
                >
                  <Download size={14} /> Download recording (.{recordingExt})
                </a>
                <span className="text-[11px] text-muted">Tap a timestamp in the report to jump here</span>
              </div>
              <p className="mt-1.5 text-xs text-muted">
                This is the audio you upload to Gemini for grading (see the steps on the right).
              </p>
            </div>
          )}

          <GeminiContextPanel store={store} skill="speaking" />

          {attempt.notes && (
            <div className="card p-5">
              <p className="eyebrow">Your Part 2 notes</p>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-ink-2">{attempt.notes}</p>
            </div>
          )}

          <TopicPrep topic={topic} mode={attempt.mode} />

          <div className="card p-5">
            <p className="eyebrow">Session Transcript ({attempt.transcript.length} turns)</p>
            <p className="mt-0.5 mb-3 text-[11px] text-muted">For your reference only — scores are evaluated directly from the audio recording, not the transcript.</p>
            <div className="space-y-2.5 text-sm">
              {attempt.transcript.map((t, i) => (
                <div key={i} className={`rounded-lg px-3 py-2 ${t.role === 'examiner' ? 'bg-paper' : 'bg-accent-soft/60'}`}>
                  <span className="text-[11px] font-bold text-muted uppercase">
                    {t.role === 'examiner' ? `Examiner (P${t.part})` : `You (P${t.part})${t.typed ? ' · typed' : ''}`}:{' '}
                  </span>
                  <span className="font-serif text-[14.5px]">{t.text}</span>
                </div>
              ))}
              {!attempt.transcript.length && <p className="text-muted">No conversation turns were recorded in this session.</p>}
            </div>
          </div>
        </aside>

        {/* Right column: 4-Criteria Grading + Utterance Upgrades */}
        <section className="space-y-5">
          {attempt.hasRecording ? (
            <GeminiGradeGuide
              kind="speaking"
              attemptId={attempt.id}
              graded={!!fb}
              getPrompt={() => buildSpeakingManualPrompt({ topic, attempt: speakingSession(attempt) })}
              recording={{ url: recordingUrl, missing: recordingMissing, fileName: `speaking-${attempt.id}.${recordingExt}` }}
              onAuto={() => gradeAutomatically(attempt)}
              onSubmit={json => gradeFromGemini(attempt, json)}
            />
          ) : (
            !fb && (
              <div className="card p-5">
                <p className="text-sm text-ink-2">
                  This session has no audio recording (microphone was off), so it cannot be graded — Speaking is evaluated strictly from spoken audio.
                </p>
              </div>
            )
          )}

          {fb && (
            <SayAgainProvider
              key={attempt.id}
              attempt={attempt}
              fb={fb}
              recordingUrl={recordingUrl}
              recordingMissing={recordingMissing}
              sessionAudio={audioElRef}
              jumpTo={jumpTo}
            >
              <div className="card overflow-hidden">
                <div className="flex flex-wrap items-center gap-6 p-5 sm:p-6">
                  <div>
                    <p className="eyebrow text-accent">Estimated Speaking Band</p>
                    <p className="num mt-1 font-serif text-[46px] leading-none font-semibold text-accent">{fmtBand(fb.scores.overall)}</p>
                    <p className="mt-1 text-[11px] text-muted">
                      {fb.gradedFrom === 'audio' ? `Graded from audio · ${fb.gradedBy ?? 'Gemini'}` : 'Legacy grade (from transcript)'}
                    </p>
                  </div>
                  <div className="grid flex-[1_1_18rem] grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {[
                      ['Fluency', fb.scores.fc],
                      ['Lexical', fb.scores.lr],
                      ['Grammar', fb.scores.gra],
                      ['Pronunc.', fb.scores.p],
                    ].map(([l, v]) => (
                      <div key={l as string} className="rounded-lg border border-line bg-paper/70 p-2.5 text-center">
                        <div className="text-[11px] text-muted">{l}</div>
                        <div className="num mt-0.5 font-serif text-xl font-bold">{fmtBand(v as number)}</div>
                      </div>
                    ))}
                  </div>
                </div>
                {(fb.confidence || (fb.gradingNotesVi?.length ?? 0) > 0) && (
                  <div className="border-t border-line px-5 py-3 text-xs sm:px-6">
                    {fb.confidence && (
                      <p>
                        <span
                          className={`mr-1.5 rounded px-1.5 py-0.5 font-bold ${
                            fb.confidence === 'high'
                              ? 'bg-good-soft text-good'
                              : fb.confidence === 'medium'
                                ? 'bg-mark text-ink'
                                : 'bg-ember-soft text-ember'
                          }`}
                        >
                          Confidence: {fb.confidence === 'high' ? 'high' : fb.confidence === 'medium' ? 'medium' : 'low'}
                        </span>
                        <span className="text-ink-2">{fb.confidenceVi}</span>
                      </p>
                    )}
                    {fb.gradingNotesVi && fb.gradingNotesVi.length > 0 && (
                      <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-ink-2">
                        {fb.gradingNotesVi.map((n, i) => (
                          <li key={i}>{n}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                <div className="border-t border-line bg-paper/60 px-5 py-4 text-sm leading-relaxed sm:px-6">
                  <p>{fb.summaryVi}</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-bold text-good">Strengths</p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-ink-2">
                        {fb.strengthsVi.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-ember">Top Priorities</p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-ink-2">
                        {fb.prioritiesVi.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3 sm:px-6">
                  <button className="btn-ghost" onClick={saveVocab} disabled={!fb.suggestedVocab.length || !!attempt.addedVocab}>
                    <Layers size={15} /> {attempt.addedVocab ? 'Vocab saved' : `Save ${fb.suggestedVocab.length} natural phrases`}
                  </button>
                  <button className="btn-ghost" onClick={saveMistakes} disabled={!fb.utteranceFixes.length || !!attempt.addedMistakes}>
                    <NotebookPen size={15} /> {attempt.addedMistakes ? 'Saved to Mistake Log' : `Add ${fb.utteranceFixes.length} fixes to Mistake Log`}
                  </button>
                </div>
                {(vocabToast || mistakeToast) && (
                  <div className="border-t border-line bg-good-soft/50 px-5 py-2 text-xs text-good sm:px-6">
                    {vocabToast && <p>{vocabToast}</p>}
                    {mistakeToast && <p>{mistakeToast}</p>}
                  </div>
                )}
              </div>

              <SayAgainFocus />

              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ['Fluency & Coherence', fb.scores.fc, fb.criteriaNotesVi.fc],
                  ['Lexical Resource', fb.scores.lr, fb.criteriaNotesVi.lr],
                  ['Grammatical Range', fb.scores.gra, fb.criteriaNotesVi.gra],
                  ['Pronunciation & Delivery', fb.scores.p, fb.criteriaNotesVi.p],
                ].map(([title, sc, note]) => (
                  <div key={title as string} className="card p-4">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-bold">{title}</span>
                      <span className="num text-xs font-bold text-accent">{fmtBand(sc as number)}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-2">{note}</p>
                  </div>
                ))}
              </div>

              {fb.pronunciationTipsVi.length > 0 && (
                <div className="card p-4 sm:p-5">
                  <p className="eyebrow text-ember">Pronunciation &amp; Intonation Tips</p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-ink-2">
                    {fb.pronunciationTipsVi.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}

              <SayAgainRest />

              <div className="card p-4 sm:p-5">
                <p className="eyebrow mb-2">Useful Vocabulary &amp; Natural Expressions</p>
                <ul className="divide-y divide-line">
                  {fb.suggestedVocab.map(v => (
                    <li key={v.word} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div>
                        <span className="font-serif font-semibold">{v.word}</span>{' '}
                        <span className="text-xs text-muted italic">({v.pos})</span>{' '}
                        <span className="text-sm text-ink-2">— {v.vi}</span>
                        <p className="mt-0.5 font-serif text-xs text-muted italic">“{v.context}”</p>
                      </div>
                      {hasWord(store, v.word) ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs text-good">
                          <Check size={13} /> Saved
                        </span>
                      ) : (
                        <button
                          className="btn-ghost shrink-0 px-2.5 py-1 text-xs"
                          onClick={() => addWord({ word: v.word, vi: v.vi, pos: v.pos, context: v.context, source: `Speaking · ${topic.title}` })}
                        >
                          + Save card
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <NextStep
                lesson={speakingLesson(store, attempt)}
                practice={followUp && { href: `/speaking/${followUp.topic.id}`, title: followUp.topic.title, reason: followUp.reason }}
              />
            </SayAgainProvider>
          )}
        </section>
      </div>
    </div>
  );
}
