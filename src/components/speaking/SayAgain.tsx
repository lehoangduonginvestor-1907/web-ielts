'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ArrowRight, Check, Loader2, Mic, Play, Square, Target, Volume2 } from 'lucide-react';
import type { SpeakingAttempt, SpeakingFeedback, SpeakingSentenceFix } from '@/lib/types';
import { getAudioBlob, saveAudioBlob } from '@/lib/audioStore';
import { createClipPlayer, type Clip, type ClipPlayer } from '@/lib/clipPlayer';
import { micErrorMessage, startMicRecording, type MicTake } from '@/lib/micRecorder';
import { clipRange, fixKey, parseTs, pickFocusUtterances, resaidCount, takeId } from '@/lib/sayAgain';
import { speak, stopSpeaking } from '@/lib/speech';
import { markResaid } from '@/lib/store';
import { fmtClock } from '@/lib/dates';

const CRITERION_NAME: Record<SpeakingSentenceFix['criterion'], string> = {
  fc: 'Fluency',
  lr: 'Lexical',
  gra: 'Grammar',
  p: 'Pronunciation',
};

const MAX_TAKE_MS = 45_000;
const MIN_TAKE_MS = 700; // ngắn hơn là bấm nhầm, không tính là đã nói lại

type Sound = 'original' | 'model' | 'take' | 'both';
type Playing = { key: string; what: Sound } | null;
type Rec = { key: string; phase: 'asking' | 'recording' | 'saving' } | null;

interface Ctx {
  attempt: SpeakingAttempt;
  fb: SpeakingFeedback;
  focus: number[];
  recordingUrl: string | null;
  recordingMissing: boolean;
  takes: Record<string, Blob> | null; // null = đang đọc từ máy
  playing: Playing;
  rec: Rec;
  notes: Record<string, string>; // lời báo của từng câu
  play: (f: SpeakingSentenceFix, what: Sound) => void;
  toggleRecord: (f: SpeakingSentenceFix) => void;
  jumpTo: (sec: number) => void;
}

const SayAgainContext = createContext<Ctx | null>(null);
const useSayAgain = () => useContext(SayAgainContext)!;

/**
 * Trạng thái chung của vòng "nói lại" cho cả báo cáo: chỉ một âm thanh và một lượt ghi tại một thời điểm.
 * Đặt key={attempt.id} để đổi buổi nói thì dừng hết và nạp lại.
 */
export function SayAgainProvider({
  attempt,
  fb,
  recordingUrl,
  recordingMissing,
  sessionAudio,
  jumpTo,
  children,
}: {
  attempt: SpeakingAttempt;
  fb: SpeakingFeedback;
  recordingUrl: string | null;
  recordingMissing: boolean;
  sessionAudio: RefObject<HTMLAudioElement | null>;
  jumpTo: (sec: number) => void; // mở đúng chỗ đó trong trình phát cả buổi
  children: ReactNode;
}) {
  const [takes, setTakes] = useState<Ctx['takes']>(null);
  const [playing, setPlaying] = useState<Playing>(null);
  const [rec, setRec] = useState<Rec>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const playerRef = useRef<ClipPlayer | null>(null);
  const soundRun = useRef(0); // giọng đọc báo xong trễ: chỉ nhận của lượt mới nhất
  const takeRef = useRef<MicTake | null>(null);
  const alive = useRef(true);

  const attemptId = attempt.id;
  const focus = useMemo(() => pickFocusUtterances(fb), [fb]);
  const keys = useMemo(() => fb.utteranceFixes.map(fixKey).join(' '), [fb]);

  useEffect(() => {
    let off = false;
    const list = keys ? keys.split(' ') : [];
    void Promise.all(list.map(async k => [k, await getAudioBlob(takeId(attemptId, k))] as const)).then(rows => {
      if (off) return;
      const saved = Object.fromEntries(rows.filter((r): r is readonly [string, Blob] => !!r[1]));
      setTakes(prev => ({ ...saved, ...prev })); // bản vừa ghi trong lúc đang đọc thì giữ
    });
    return () => {
      off = true;
    };
  }, [attemptId, keys]);

  const silence = useCallback(() => {
    soundRun.current++;
    playerRef.current?.stop();
    stopSpeaking();
    setPlaying(null);
  }, []);

  // Rời báo cáo: tắt tiếng và nhả micro
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      playerRef.current?.stop();
      stopSpeaking();
      takeRef.current?.stop();
    };
  }, []);

  // Bấm phát ở trình phát cả buổi thì dừng đoạn đang nghe ở đây
  useEffect(() => {
    const onPlay = () => silence();
    document.addEventListener('play', onPlay, true);
    return () => document.removeEventListener('play', onPlay, true);
  }, [silence]);

  const note = (key: string, text: string) => setNotes(n => ({ ...n, [key]: text }));

  const play = (f: SpeakingSentenceFix, what: Sound) => {
    const key = fixKey(f);
    const again = playing?.key === key && playing.what === what;
    silence();
    sessionAudio.current?.pause();
    if (again) return; // bấm lần nữa để dừng
    note(key, '');
    const me = ++soundRun.current;
    const ended = (ok: boolean, failText: string) => {
      if (me !== soundRun.current || !alive.current) return;
      setPlaying(null);
      if (!ok) note(key, failText);
    };
    setPlaying({ key, what });
    if (what === 'model') {
      speak(f.improved, 0.9, ok => ended(ok, 'This browser can’t read the sentence aloud. Read it yourself, then record.'));
      return;
    }
    const range = clipRange(f, attempt.seconds);
    const original: Clip[] = recordingUrl && range ? [{ src: recordingUrl, ...range }] : [];
    const take = takes?.[key];
    const mine: Clip[] = take ? [{ src: take }] : [];
    const clips = what === 'original' ? original : what === 'take' ? mine : [...original, ...mine];
    (playerRef.current ??= createClipPlayer()).play(clips, ok => ended(ok, 'This recording can’t be played in this browser.'));
  };

  const record = async (f: SpeakingSentenceFix) => {
    const key = fixKey(f);
    silence();
    sessionAudio.current?.pause();
    note(key, '');
    setRec({ key, phase: 'asking' });
    let take: MicTake;
    try {
      take = await startMicRecording();
    } catch (e) {
      if (alive.current) {
        setRec(null);
        note(key, micErrorMessage(e));
      }
      return;
    }
    if (!alive.current) return take.stop(); // đã rời trang trong lúc chờ cấp quyền
    takeRef.current = take;
    const startedAt = Date.now();
    setRec({ key, phase: 'recording' });
    const limit = setTimeout(take.stop, MAX_TAKE_MS);
    const blob = await take.done;
    clearTimeout(limit);
    takeRef.current = null;
    if (!alive.current) return;
    if (!blob.size || Date.now() - startedAt < MIN_TAKE_MS) {
      setRec(null);
      note(key, 'That was too short to keep. Press Record, say the whole sentence, then press Stop.');
      return;
    }
    setRec({ key, phase: 'saving' });
    const saved = await saveAudioBlob(takeId(attemptId, key), blob);
    markResaid(attemptId, key);
    if (!alive.current) return;
    setTakes(t => ({ ...t, [key]: blob }));
    setRec(null);
    if (!saved) note(key, 'This browser couldn’t store the recording. You can play it now, but it will be gone when you leave this page.');
  };

  const toggleRecord = (f: SpeakingSentenceFix) => {
    if (rec?.phase === 'recording' && rec.key === fixKey(f)) takeRef.current?.stop();
    else if (!rec) void record(f);
  };

  return (
    <SayAgainContext value={{ attempt, fb, focus, recordingUrl, recordingMissing, takes, playing, rec, notes, play, toggleRecord, jumpTo }}>
      {children}
    </SayAgainContext>
  );
}

/** Hai câu quan trọng nhất, đứng ngay sau bảng điểm, kèm số câu đã nói lại của cả báo cáo. */
export function SayAgainFocus() {
  const { attempt, fb, focus, recordingMissing } = useSayAgain();
  const { done, total } = resaidCount(attempt);
  if (!total) return null;
  return (
    <section className="card p-4 sm:p-6" aria-label="Say it again">
      <div className="flex items-baseline justify-between gap-3">
        <p className="eyebrow flex items-center gap-1.5 text-ember">
          <Target size={13} /> Fix these first
        </p>
        <span className={`num shrink-0 text-xs font-bold ${done === total ? 'text-good' : 'text-muted'}`} aria-live="polite">
          {done}/{total} said again
        </span>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
        Listen to your original, listen to the improved sentence, then record yourself saying it. Compare the two by ear: the app doesn’t score your
        pronunciation.
      </p>
      {(recordingMissing || !attempt.hasRecording) && (
        <p className="mt-2 rounded-lg bg-sunk px-3 py-2 text-xs leading-relaxed text-ink-2">
          {attempt.hasRecording
            ? 'The recording of this session isn’t in this browser (recordings stay on the device you spoke on), so your original clips can’t be played here. You can still record the improved sentences.'
            : 'This session was saved without a recording, so there are no original clips to play. You can still record the improved sentences.'}
        </p>
      )}
      <ol className="mt-4 divide-y divide-line border-t border-line">
        {focus.map((idx, k) => (
          <li key={idx} className="py-4 last:pb-0">
            <FixBody f={fb.utteranceFixes[idx]} rank={k + 1} />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Các câu còn lại. */
export function SayAgainRest() {
  const { fb, focus } = useSayAgain();
  const rest = fb.utteranceFixes.map((f, idx) => ({ f, idx })).filter(({ idx }) => !focus.includes(idx));
  if (!rest.length) return null;
  return (
    <div>
      <h3 className="mb-3 font-serif text-xl font-semibold">More Utterance Upgrades</h3>
      <ul className="space-y-3">
        {rest.map(({ f, idx }) => (
          <li key={idx} className="card p-4">
            <FixBody f={f} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function FixBody({ f, rank }: { f: SpeakingSentenceFix; rank?: number }) {
  const { attempt, recordingUrl, recordingMissing, takes, playing, rec, notes, play, toggleRecord, jumpTo } = useSayAgain();
  const key = fixKey(f);
  const range = clipRange(f, attempt.seconds);
  const at = parseTs(f.at) ?? 0;
  const saidAt = attempt.resaid?.[key];
  const hasTake = !!takes?.[key];
  const mine = rec?.key === key ? rec.phase : null;
  const isOn = (what: Sound) => playing?.key === key && playing.what === what;
  const canOriginal = !!recordingUrl && !!range;
  const noRecording = recordingMissing || !attempt.hasRecording;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {rank && (
          <span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-ember-soft font-bold text-ember">{rank}</span>
        )}
        <span className="rounded bg-sunk px-2 py-0.5 font-bold">{CRITERION_NAME[f.criterion]}</span>
        {f.errorPattern && <span className="rounded bg-ember-soft px-2 py-0.5 font-medium text-ember">{f.errorPattern}</span>}
        {saidAt && (
          <span className="inline-flex items-center gap-1 rounded bg-good-soft px-2 py-0.5 font-bold text-good">
            <Check size={12} /> Said again
          </span>
        )}
        {range && (
          <button
            type="button"
            onClick={() => jumpTo(at)}
            disabled={!recordingUrl || !!rec}
            className="num ml-auto rounded border border-line-strong px-1.5 py-0.5 font-semibold text-accent hover:bg-accent-soft disabled:opacity-50"
            title="Open this moment in the full recording"
          >
            {fmtClock(at)}
          </button>
        )}
      </div>

      <p className="mt-2 font-serif text-[14.5px] text-bad line-through decoration-1">{f.original}</p>
      <p className="mt-1 font-serif text-[15px] font-medium text-good">→ {f.improved}</p>
      <p className="mt-2 text-xs leading-relaxed text-ink-2">{f.reasonVi}</p>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <SoundButton on={isOn('original')} disabled={!canOriginal || !!rec} onClick={() => play(f, 'original')} icon={<Play size={14} />}>
          Your original
        </SoundButton>
        <SoundButton on={isOn('model')} disabled={!!rec} onClick={() => play(f, 'model')} icon={<Volume2 size={14} />}>
          Improved
        </SoundButton>
        <button
          type="button"
          onClick={() => toggleRecord(f)}
          disabled={(!!rec && mine !== 'recording') || takes === null}
          className={`btn-primary col-span-2 px-3 py-2 text-[13px] ${mine === 'recording' ? 'bg-bad hover:bg-bad' : ''}`}
        >
          {mine === 'recording' ? (
            <>
              <Square size={13} fill="currentColor" /> Stop <TakeClock />
            </>
          ) : mine ? (
            <>
              <Loader2 size={14} className="animate-spin" /> {mine === 'asking' ? 'Waiting for the microphone…' : 'Saving…'}
            </>
          ) : (
            <>
              <Mic size={14} /> {hasTake ? 'Record again' : 'Record yourself'}
            </>
          )}
        </button>
      </div>

      {hasTake && (
        <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-accent-soft/60 p-2 sm:flex sm:flex-wrap">
          <SoundButton on={isOn('take')} disabled={!!rec} onClick={() => play(f, 'take')} icon={<Play size={14} />}>
            Your new take
          </SoundButton>
          {canOriginal && (
            <SoundButton on={isOn('both')} disabled={!!rec} onClick={() => play(f, 'both')} icon={<Play size={14} />}>
              Original <ArrowRight size={12} className="-mx-1" /> new
            </SoundButton>
          )}
        </div>
      )}

      {!range && !noRecording && (
        <p className="mt-2 text-xs text-muted">
          No usable timestamp came with this sentence, so your original clip can’t be found automatically. Look for it in the full session recording.
        </p>
      )}
      {saidAt && takes && !hasTake && !mine && (
        <p className="mt-2 text-xs text-muted">You said this one again, but that recording isn’t in this browser. Record it here to compare.</p>
      )}
      <p role="status" className={notes[key] ? 'mt-2 rounded-lg bg-ember-soft px-3 py-2 text-xs leading-relaxed text-ink' : 'sr-only'}>
        {notes[key]}
      </p>
    </>
  );
}

function SoundButton({ on, disabled, onClick, icon, children }: { on: boolean; disabled: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      className={`btn-ghost px-3 py-2 text-[13px] ${on ? 'border-accent text-accent' : ''}`}
    >
      {on ? <Square size={13} fill="currentColor" /> : icon}
      {children}
    </button>
  );
}

/** Đồng hồ của lượt đang ghi. */
function TakeClock() {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSec(s => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="num">{fmtClock(sec)}</span>;
}
