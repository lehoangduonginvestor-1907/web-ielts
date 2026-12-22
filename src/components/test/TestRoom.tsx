'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AArrowDown, AArrowUp, ArrowLeft, Flag, Headphones, BookOpen, Clock, X } from 'lucide-react';
import type { Answers, Attempt, Explanation, Group, ListeningPart, Passage as PassageT, Skill, TestIndexEntry } from '@/lib/types';
import { expandFocus, gradeGroups, isFilled } from '@/lib/scoring';
import { draftKey, getStore, logSeconds, recordAttempt, update, useStore } from '@/lib/store';
import { tierOf, tierUnits } from '@/lib/progress';
import { emitCelebration } from '@/lib/celebrate';
import { usePref } from '@/lib/hooks';
import { fmtClock } from '@/lib/dates';
import { lessonFor, type LessonDef } from '@/lib/skills';
import { SealMascot } from '../Mascots';
import GroupView from './GroupView';
import Passage from './Passage';
import AudioBar, { type AudioHandle } from './AudioBar';
import Transcript from './Transcript';
import Dictation, { type DictationItem } from './Dictation';
import { hasTiming, startBefore, textRange } from '@/lib/timing';
import ReviewSummary from './ReviewSummary';
import { AttemptHistoryButton, AttemptHistoryList } from '../AttemptHistory';
import { testHistory, type HistoryItem } from '@/lib/history';

export interface RoomProps {
  testId: string;
  book: number;
  testNo: number;
  skill: Skill;
  units: (PassageT | ListeningPart)[];
  index?: TestIndexEntry[];
  initialMode: 'practice' | 'exam';
  focus?: number[];
  drill?: boolean; // luyện theo dạng: focus là các câu của một nhóm
  attemptId?: string;
}

type Phase = 'intro' | 'doing' | 'review';

// Câu n đã có câu trả lời chưa (dạng chọn nhiều đáp án lưu chung ở câu đầu nhóm)
function isAnswered(groups: Group[], answers: Answers, n: number): boolean {
  const g = groups.find(x => x.questions.some(q => q.n === n));
  if (g?.kind === 'multi') {
    const picked = (answers[g.from] as string[] | undefined) ?? [];
    return picked.length > g.questions.findIndex(q => q.n === n);
  }
  return isFilled(answers[n]);
}

const FS_KEY = 'ielts.fontsize';

export default function TestRoom(props: RoomProps) {
  const { testId, book, testNo, skill, units, index, focus, drill } = props;
  const home = drill ? '/skills' : '/practice';
  const router = useRouter();
  const store = useStore();
  const isReading = skill === 'reading';
  const unitNums = units.map(u => u.n);
  const dKey = draftKey(testId, skill, unitNums, focus);
  const allGroups = useMemo(() => units.flatMap(u => u.groups), [units]);
  const [onlyWrong, setOnlyWrong] = useState(false); // xem lại: chỉ hiện nhóm câu có câu sai
  const shownGroups = (u: PassageT | ListeningPart) =>
    focus?.length ? u.groups.filter(g => g.questions.some(q => focus.includes(q.n))) : u.groups;
  const qNums = useMemo(() => {
    const all = allGroups.flatMap(g => g.questions.map(q => q.n));
    const scored = expandFocus(allGroups, focus); // nhóm "chọn HAI" được chấm cả nhóm
    return scored?.length ? all.filter(n => scored.includes(n)) : all;
  }, [allGroups, focus]);

  const reviewAttempt = useMemo(
    () => (props.attemptId && store ? store.attempts.find(a => a.id === props.attemptId) : undefined),
    [props.attemptId, store],
  );

  // Dạng câu trong bài mà người học chưa đọc bài "cách làm": gợi ý ngay ở màn mở đầu
  const hints = useMemo(() => {
    const out: LessonDef[] = [];
    if (!store) return out;
    for (const g of allGroups) {
      if (focus?.length && !g.questions.some(q => focus.includes(q.n))) continue;
      const l = lessonFor(skill, g.type);
      if (l && !out.includes(l) && !store.lessons[l.slug]?.done) out.push(l);
    }
    return out;
  }, [store, allGroups, focus, skill]);

  const [phase, setPhase] = useState<Phase>(props.attemptId ? 'review' : 'intro');
  // Mọi lần làm đề này (các phần đang mở), mới nhất trước
  const history = useMemo(() => (store ? testHistory(store, testId, skill, units.map(u => u.n)) : []), [store, testId, skill, units]);
  const [mode, setMode] = useState<'practice' | 'exam'>(focus?.length ? 'practice' : props.initialMode);
  const [untimed, setUntimed] = useState(false); // thi thử nhưng tắt giới hạn giờ (không tự nộp)
  const [answers, setAnswers] = useState<Answers>({});
  const [flagged, setFlagged] = useState<number[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [unitIdx, setUnitIdx] = useState(0);
  const [resumed, setResumed] = useState(false); // làm tiếp từ bản nháp
  const [current, setCurrent] = useState<number | null>(null);
  const [evidence, setEvidence] = useState<string | null>(null);
  // Mở một lần làm khác từ danh sách lịch sử (cùng trang, chỉ đổi ?attempt=): chuyển sang xem lần đó
  const [seenAttempt, setSeenAttempt] = useState(props.attemptId);
  if (props.attemptId !== seenAttempt) {
    setSeenAttempt(props.attemptId);
    if (props.attemptId) {
      setPhase('review');
      setEvidence(null);
      setOnlyWrong(false);
    }
  }
  const [mobilePane, setMobilePane] = useState<'text' | 'questions'>('questions');
  const [fontPref, setFontPref] = usePref<string>(FS_KEY, '17');
  const fontSize = Math.min(22, Math.max(14, Number(fontPref) || 17));
  const [confirm, setConfirm] = useState<null | 'submit' | 'exit'>(null);
  const [audioDone, setAudioDone] = useState<number | null>(null); // thi thử nghe: mốc bắt đầu 2 phút kiểm tra
  const audioRef = useRef<AudioHandle>(null);
  const seekOnStart = useRef<{ t: number; play: boolean } | null>(null);
  const [dictating, setDictating] = useState<DictationItem[] | null>(null);
  // Làm lại câu sai / luyện theo dạng phần nghe: tua sẵn tới ngay trước đoạn của các câu cần làm
  const startAt = useMemo(() => {
    if (isReading || !focus?.length || units.length !== 1) return undefined;
    const part = units[0] as ListeningPart;
    return hasTiming(part.script) ? startBefore(part.script, part.groups, Math.min(...focus)) : undefined;
  }, [isReading, focus, units]);
  const pendingPlay = useRef(false);
  const unloggedSeconds = useRef(0);

  const changeFont = (d: number) => setFontPref(String(Math.min(22, Math.max(14, fontSize + d))));

  const draft = store?.drafts[dKey];
  const hasDraft = !!draft && (Object.keys(draft.answers).length > 0 || draft.seconds >= 30);
  const examUntimed = mode === 'exam' && untimed;
  // Có bản nháp: màn mở đầu chọn sẵn đúng chế độ đã làm dở (một lần, khi dữ liệu vừa tải xong)
  const [draftSynced, setDraftSynced] = useState(false);
  if (!draftSynced && phase === 'intro' && hasDraft && draft) {
    setDraftSynced(true);
    if (!focus?.length && draft.mode) setMode(draft.mode);
    setUntimed(!!draft.untimed);
  }

  // Phần nghe: nhớ đang nghe tới giây nào để lần sau mở lại tua đúng chỗ
  const [audioPos, setAudioPos] = useState({ u: 0, t: 0 }); // u = phần (unitIdx) mà mốc t thuộc về
  const audioAt = audioPos.u === unitIdx ? audioPos.t : 0;
  useEffect(() => {
    if (phase !== 'doing' || isReading) return;
    let off: (() => void) | undefined;
    const u = unitIdx;
    const t = setTimeout(() => {
      off = audioRef.current?.onTime(s => {
        const sec = Math.floor(s);
        setAudioPos(prev => (prev.u === u && prev.t === sec ? prev : { u, t: sec }));
      });
    }, 0);
    return () => {
      clearTimeout(t);
      off?.();
    };
  }, [phase, isReading, unitIdx]);

  // ---------- Đồng hồ ----------
  const limit = mode === 'exam' && isReading && !untimed ? units.length * 20 * 60 : null;
  // Thi thử: đồng hồ chạy theo giờ thực, kể cả khi chuyển tab hay máy ngủ (như trong phòng thi).
  // Luyện tập: chỉ đếm lúc đang mở trang. Thời gian học trong ngày luôn chỉ đếm lúc đang mở trang.
  const clock = useRef<{ at: number; from: number } | null>(null);
  useEffect(() => {
    if (phase !== 'doing') return;
    clock.current = null;
    const id = setInterval(() => {
      if (mode === 'exam' && !untimed) {
        setSeconds(s => {
          clock.current ??= { at: Date.now() - 1000, from: s };
          return clock.current.from + Math.floor((Date.now() - clock.current.at) / 1000);
        });
      } else if (!document.hidden) {
        setSeconds(s => s + 1);
      }
      if (document.hidden) return;
      unloggedSeconds.current += 1;
      if (unloggedSeconds.current >= 30) {
        logSeconds(unloggedSeconds.current);
        unloggedSeconds.current = 0;
      }
    }, 1000);
    return () => clearInterval(id);
  }, [phase, mode, untimed]);

  // Ghi nốt thời gian khi rời trang
  useEffect(() => {
    const flush = () => {
      if (unloggedSeconds.current > 0) {
        logSeconds(unloggedSeconds.current);
        unloggedSeconds.current = 0;
      }
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  // Lưu nháp: mọi thay đổi (câu trả lời, cờ, phần đang làm, đồng hồ, vị trí audio) được ghi sau 0,4 giây,
  // và ghi ngay khi rời trang/chuyển tab để tắt máy giữa chừng cũng không mất gì.
  const latestDraft = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (phase !== 'doing') {
      latestDraft.current = null;
      return;
    }
    const write = () =>
      update(s => {
        s.drafts[dKey] = {
          answers,
          seconds,
          flagged,
          startedAt,
          mode,
          unitIdx,
          ...(examUntimed ? { untimed: true } : {}),
          ...(!isReading && audioAt > 0 ? { audioAt } : {}),
        };
      });
    latestDraft.current = write;
    const t = setTimeout(write, 400);
    return () => clearTimeout(t);
  }, [answers, flagged, seconds, phase, dKey, startedAt, mode, unitIdx, examUntimed, isReading, audioAt]);
  useEffect(() => {
    const saveNow = () => latestDraft.current?.();
    const onVis = () => document.visibilityState === 'hidden' && saveNow();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', saveNow);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', saveNow);
      saveNow(); // rời bài bằng nút Thoát / chuyển trang trong app
    };
  }, []);

  const submit = useCallback(() => {
    setConfirm(null);
    latestDraft.current = null; // đã nộp: không ghi lại bản nháp khi rời trang
    if (unloggedSeconds.current > 0) {
      logSeconds(unloggedSeconds.current);
      unloggedSeconds.current = 0;
    }
    const graded = gradeGroups(allGroups, answers, focus);
    const blank = qNums.filter(n => !isAnswered(allGroups, answers, n));
    const attempt: Attempt = {
      id: `a${Date.now().toString(36)}`,
      testId,
      skill,
      units: unitNums,
      mode,
      focus,
      ...(drill ? { drill: true } : {}),
      startedAt: startedAt || Date.now(),
      finishedAt: Date.now(),
      seconds,
      answers,
      ...graded,
      blank,
      incomplete: qNums.length - blank.length < qNums.length / 2,
      ...(resumed ? { resumed: true } : {}),
      ...(examUntimed ? { untimed: true } : {}),
    };
    const prevTier = index ? tierOf(getStore(), skill, index) : null;
    recordAttempt(attempt);
    if (index && prevTier !== null) {
      const nextTier = tierOf(getStore(), skill, index);
      if (nextTier > prevTier) {
        const unlocked = tierUnits(skill, nextTier);
        const newest = unlocked[unlocked.length - 1];
        const unitLabel = skill === 'listening' ? `Part ${newest}` : `Passage ${newest}`;
        emitCelebration({
          kind: 'tier_up',
          character: 'seal',
          title: `${skill === 'listening' ? 'Listening' : 'Reading'} Tier Unlocked!`,
          detail: `You averaged 70%+ and unlocked ${unitLabel} in your learning path.`,
          badge: 'star',
          sfx: 'celebrate',
        });
      }
    }
    setPhase('review');
    setEvidence(null);
    window.scrollTo({ top: 0 });
    const url = new URL(window.location.href);
    url.searchParams.set('attempt', attempt.id);
    router.replace(url.pathname + url.search, { scroll: false });
  }, [allGroups, qNums, answers, focus, drill, testId, skill, unitNums, mode, startedAt, seconds, resumed, examUntimed, index, router]);

  // Hết giờ (thi thử Reading) hoặc hết 2 phút kiểm tra (thi thử Listening). Tắt giờ thì không bao giờ tự nộp.
  const remaining = limit !== null ? limit - seconds : audioDone !== null && !untimed ? 120 - (seconds - audioDone) : null;
  useEffect(() => {
    if (phase !== 'doing' || remaining === null || remaining > 0) return;
    const t = setTimeout(submit, 0);
    return () => clearTimeout(t);
  }, [remaining, phase, submit]);

  const start = (resume: boolean) => {
    const m = focus?.length ? 'practice' : resume && draft?.mode ? draft.mode : mode;
    if (resume && draft) {
      // Làm tiếp sau khi bị gián đoạn: quay về đúng phần, đúng chế độ và (phần nghe) đúng chỗ đang nghe.
      // Bài này vẫn được chữa như thường nhưng không tính vào band (có thời gian nghỉ giữa chừng).
      setAnswers(draft.answers);
      setSeconds(draft.seconds);
      setFlagged(draft.flagged);
      setStartedAt(draft.startedAt);
      setUnitIdx(Math.min(draft.unitIdx ?? 0, units.length - 1));
      setResumed(true);
      setMode(m);
      setUntimed(!!draft.untimed);
      setAudioPos({ u: Math.min(draft.unitIdx ?? 0, units.length - 1), t: draft.audioAt ?? 0 });
    } else {
      setAnswers({});
      setSeconds(0);
      setFlagged([]);
      setStartedAt(Date.now());
      setUnitIdx(0);
      setResumed(false);
      setAudioPos({ u: 0, t: 0 });
    }
    setAudioDone(null);
    setPhase('doing');
    const savedAt = resume && !isReading ? (draft?.audioAt ?? 0) : 0;
    if (savedAt > 0) {
      // lùi 3 giây cho khỏi hụt câu đang nghe dở; thi thử thì phát tiếp luôn
      seekOnStart.current = { t: Math.max(0, savedAt - 3), play: m === 'exam' };
    } else {
      if (!isReading && m === 'exam') pendingPlay.current = true;
      if (startAt) seekOnStart.current = { t: startAt, play: false };
    }
  };

  useEffect(() => {
    if (phase !== 'doing' || seekOnStart.current === null) return;
    const { t, play } = seekOnStart.current;
    seekOnStart.current = null;
    setTimeout(() => audioRef.current?.seek(t, play), 200);
  }, [phase]);

  // Thi thử nghe: tự phát khi vào bài
  useEffect(() => {
    if (phase === 'doing' && pendingPlay.current) {
      pendingPlay.current = false;
      setTimeout(() => audioRef.current?.play(), 300);
    }
  }, [phase, unitIdx]);

  const onAnswer = (n: number, v: string | string[]) => {
    setAnswers(a => ({ ...a, [n]: v }));
    setCurrent(n);
  };

  const unitOf = (n: number) => units.findIndex(u => u.groups.some(g => g.questions.some(q => q.n === n)));
  const goTo = (n: number) => {
    const i = unitOf(n);
    const locked = mode === 'exam' && !isReading && phase === 'doing';
    if (i >= 0 && i !== unitIdx && !locked) setUnitIdx(i);
    setCurrent(n);
    setMobilePane('questions');
    setTimeout(() => document.getElementById(`q-${n}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  };

  const shownAnswers = phase === 'review' && reviewAttempt ? reviewAttempt.answers : answers;
  const answered = (n: number) => isAnswered(allGroups, shownAnswers, n);
  const unanswered = qNums.filter(n => !answered(n)).length;
  const tooFew = qNums.length - unanswered < qNums.length / 2; // nộp lúc này sẽ không được tính

  const title = `Cambridge ${book} · Test ${testNo}`;
  const unitLabel = (u: PassageT | ListeningPart) => (isReading ? `Passage ${u.n}` : `Part ${u.n}`);
  const unit = units[unitIdx];
  const results = phase === 'review' ? reviewAttempt?.results : undefined;
  const locate = (ex: Explanation) => {
    setEvidence(null);
    setTimeout(() => setEvidence(ex.evidence ?? null), 10);
    setMobilePane('text');
  };
  // Xem lại bài nghe: phát lại đúng đoạn chứa đáp án (và tô nó trong transcript)
  const clipOf = (ex: Explanation) => (isReading ? null : textRange((unit as ListeningPart).script, ex.evidence));
  const replay = (ex: Explanation) => {
    const r = textRange((unit as ListeningPart).script, ex.evidence);
    if (!r) return;
    locate(ex);
    audioRef.current?.playRange(Math.max(0, r.start - 0.4), r.end + 0.5);
  };
  // Chép chính tả: câu dẫn chứng của các câu nghe sai (mọi phần trong bài)
  const dictationItems: DictationItem[] = [];
  if (!isReading && phase === 'review' && results) {
    const seen = new Set<string>();
    for (const u of units as ListeningPart[]) {
      for (const g of u.groups)
        for (const q of g.questions) {
          const ev = q.explain?.evidence;
          if (results[q.n] !== false || !ev || seen.has(ev)) continue;
          const r = textRange(u.script, ev);
          if (!r) continue;
          seen.add(ev);
          dictationItems.push({ n: q.n, audio: `/api/audio/${u.audio}`, start: r.start, end: r.end, text: ev });
        }
    }
  }
  const openDictation = (items: DictationItem[]) => {
    audioRef.current?.pause();
    setDictating(items);
  };
  // Chép riêng một câu sai, ngay từ thẻ lời giải của câu đó
  const dictateOne = (n: number, ex: Explanation) => {
    const r = clipOf(ex);
    if (!r || !ex.evidence) return;
    openDictation([{ n, audio: `/api/audio/${(unit as ListeningPart).audio}`, start: r.start, end: r.end, text: ex.evidence }]);
  };

  // ---------- Màn mở đầu ----------
  if (phase === 'intro') {
    return (
      <Intro
        title={title}
        skill={skill}
        units={units.map(u => ({ n: u.n, title: u.title, label: unitLabel(u) }))}
        count={qNums.length}
        mode={mode}
        setMode={setMode}
        focus={focus}
        drill={drill}
        home={home}
        hints={hints}
        startAt={startAt}
        untimed={untimed}
        setUntimed={setUntimed}
        draft={
          hasDraft && draft
            ? {
                answered: qNums.filter(n => isAnswered(allGroups, draft.answers, n)).length,
                seconds: draft.seconds,
                mode: focus?.length ? 'practice' : (draft.mode ?? 'practice'),
                untimed: !!draft.untimed,
                unit: units.length > 1 ? unitLabel(units[Math.min(draft.unitIdx ?? 0, units.length - 1)]) : undefined,
                audioAt: !isReading ? draft.audioAt : undefined,
              }
            : null
        }
        onStart={start}
        history={history}
      />
    );
  }

  if (phase === 'review' && !reviewAttempt) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6 text-center text-muted">
        {store ? (
          <div>
            <p>This attempt wasn’t found on this device.</p>
            <Link href="/practice" className="btn-ghost mt-4">
              Back to Practice
            </Link>
          </div>
        ) : (
          'Loading…'
        )}
      </div>
    );
  }

  const isListeningExam = !isReading && mode === 'exam' && phase === 'doing';
  const wrongNums = results ? Object.keys(results).map(Number).filter(n => !results[n]) : [];
  const visibleGroups = (u: PassageT | ListeningPart) =>
    phase === 'review' && onlyWrong ? shownGroups(u).filter(g => g.questions.some(q => results?.[q.n] === false)) : shownGroups(u);
  const groupProps = {
    answers: shownAnswers,
    onAnswer: phase === 'doing' ? onAnswer : undefined,
    review: results ? { results } : undefined,
    focus,
    onLocate: locate,
    reasonFor: phase === 'review' ? { testId, skill } : undefined,
    wordGuard: phase === 'doing' && mode === 'practice',
    onReplay: phase === 'review' && !isReading ? replay : undefined,
    onDictate: phase === 'review' && !isReading ? dictateOne : undefined,
    hasClip: phase === 'review' && !isReading ? (ex: Explanation) => !!clipOf(ex) : undefined,
  };
  const filterBar =
    phase === 'review' && wrongNums.length > 0 ? (
      <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
        <div className="inline-flex rounded-lg border border-line-strong bg-surface p-1">
          {([false, true] as const).map(w => (
            <button
              key={String(w)}
              onClick={() => setOnlyWrong(w)}
              className={`rounded-md px-3 py-1 font-medium ${onlyWrong === w ? 'bg-ink text-paper' : 'text-ink-2'}`}
            >
              {w ? `Missed only (${wrongNums.length})` : `All (${qNums.length})`}
            </button>
          ))}
        </div>
        {onlyWrong && visibleGroups(unit).length === 0 && (
          <span className="text-muted">No missed questions in this {isReading ? 'passage' : 'part'}.</span>
        )}
        {dictationItems.length > 0 && (
          <button className="btn-ghost ml-auto" onClick={() => openDictation(dictationItems)}>
            <Headphones size={15} /> Dictation for {dictationItems.length} missed {dictationItems.length === 1 ? 'clip' : 'clips'}
          </button>
        )}
      </div>
    ) : null;
  // Phần nghe có bản đồ: nới rộng khung để hình đủ lớn, các nhóm câu khác giữ bề rộng cũ
  const wide = !isReading && phase !== 'review' && unit.groups.some(g => g.image);
  const narrow = wide ? 'mx-auto max-w-[44rem]' : '';

  return (
    <div className="flex h-dvh flex-col bg-paper" style={{ ['--passage-size' as string]: `${fontSize}px` }}>
      {/* ---------- Top bar ---------- */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 sm:px-4">
        <button
          className="btn-quiet"
          onClick={() => (phase === 'doing' ? setConfirm('exit') : router.push(home))}
          aria-label="Exit"
        >
          {phase === 'doing' ? <X size={18} /> : <ArrowLeft size={18} />}
        </button>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold">
            <span className="sm:hidden">
              Cam {book} · Test {testNo}
            </span>
            <span className="hidden sm:inline">{title}</span>
          </div>
          <div className="flex items-center gap-1.5 overflow-hidden text-xs whitespace-nowrap text-muted">
            {isReading ? <BookOpen size={12} /> : <Headphones size={12} />}
            {isReading ? 'Reading' : 'Listening'}
            {drill ? ' · type drill' : focus?.length ? ' · mistake retry' : mode === 'exam' ? (untimed ? ' · exam · no time limit' : ' · exam mode') : ' · practice mode'}
          </div>
        </div>

        {units.length > 1 && (
          <nav className="ml-2 hidden items-center gap-1 md:flex">
            {units.map((u, i) => (
              <button
                key={u.n}
                disabled={isListeningExam}
                onClick={() => setUnitIdx(i)}
                className={`rounded-md px-2.5 py-1 text-[13px] font-semibold transition-colors ${
                  i === unitIdx ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-sunk disabled:hover:bg-transparent'
                }`}
              >
                {unitLabel(u)}
              </button>
            ))}
          </nav>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-1">
          {isReading && (
            <div className="mr-1 hidden items-center sm:flex">
              <button className="btn-quiet px-2" onClick={() => changeFont(-1)} aria-label="Decrease font size">
                <AArrowDown size={17} />
              </button>
              <button className="btn-quiet px-2" onClick={() => changeFont(1)} aria-label="Increase font size">
                <AArrowUp size={17} />
              </button>
            </div>
          )}
          {phase === 'doing' && (
            <div
              className={`num mr-1 flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[14px] font-semibold sm:mr-2 sm:px-2 ${
                remaining !== null && remaining < 300 ? 'bg-bad-soft text-bad' : 'text-ink-2'
              }`}
              title={remaining !== null ? 'Time remaining' : 'Time elapsed'}
            >
              <Clock size={14} />
              {remaining !== null ? fmtClock(remaining) : fmtClock(seconds)}
            </div>
          )}
          {phase === 'review' && <AttemptHistoryButton items={history} currentId={reviewAttempt?.id} />}
          {phase === 'doing' ? (
            <button className="btn-primary whitespace-nowrap" onClick={() => (unanswered ? setConfirm('submit') : submit())}>
              Submit
            </button>
          ) : (
            <Link
              href={`/test/${testId}/${skill}?p=${unitNums.join(',')}${drill && focus ? `&focus=${focus.join(',')}&drill=1` : ''}`}
              className="btn-ghost whitespace-nowrap"
              onClick={() => setPhase('intro')}
            >
              Try again
            </Link>
          )}
        </div>
      </header>

      {/* ---------- Main content ---------- */}
      {isReading ? (
        <>
          <div className="flex border-b border-line bg-surface lg:hidden">
            {(['text', 'questions'] as const).map(k => (
              <button
                key={k}
                onClick={() => setMobilePane(k)}
                className={`flex-1 py-2 text-[13px] font-semibold ${mobilePane === k ? 'border-b-2 border-ink text-ink' : 'text-muted'}`}
              >
                {k === 'text' ? 'Passage' : 'Questions'}
              </button>
            ))}
          </div>
          <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className={`scroll-thin min-h-0 overflow-y-auto border-line bg-surface lg:border-r ${mobilePane === 'text' ? 'block' : 'hidden lg:block'}`}>
              <div className="mx-auto max-w-[44rem] py-8 pr-6 pl-12 sm:pr-10 sm:pl-16">
                <Passage
                  testId={testId}
                  passage={unit as PassageT}
                  evidence={evidence}
                  source={`Cam ${book} · Test ${testNo} · Reading ${unit.n}`}
                />
              </div>
            </div>
            <div className={`scroll-thin min-h-0 overflow-y-auto ${mobilePane === 'questions' ? 'block' : 'hidden lg:block'}`}>
              <div className="mx-auto max-w-[42rem] px-5 py-8 sm:px-8">
                {phase === 'review' && reviewAttempt && (
                  <ReviewSummary attempt={reviewAttempt} units={units} testId={testId} source={`Cam ${book} · Test ${testNo}`} />
                )}
                {filterBar}
                {visibleGroups(unit).map(g => (
                  <GroupView key={g.from} g={g} {...groupProps} />
                ))}
                <UnitPager units={units} idx={unitIdx} setIdx={setUnitIdx} label={unitLabel} />
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
          <div className={`mx-auto px-4 py-6 sm:px-8 ${phase === 'review' ? 'max-w-6xl' : wide ? 'max-w-5xl' : 'max-w-3xl'}`}>
            <div className="sticky top-0 z-10 -mx-1 bg-paper/95 px-1 pt-1 pb-3 backdrop-blur">
              <div className={narrow}>
              <AudioBar
                key={(unit as ListeningPart).audio}
                ref={audioRef}
                src={`/api/audio/${(unit as ListeningPart).audio}`}
                label={`Part ${unit.n} · ${unit.title}`}
                locked={isListeningExam}
                onEnded={() => {
                  if (!isListeningExam) return;
                  if (unitIdx < units.length - 1) {
                    pendingPlay.current = true;
                    setUnitIdx(i => i + 1);
                    window.scrollTo({ top: 0 });
                  } else {
                    setAudioDone(seconds);
                  }
                }}
              />
              {isListeningExam && audioDone !== null && (
                <p className="mt-2 rounded-md bg-ember-soft px-3 py-1.5 text-center text-[13px] font-medium text-ember">
                  {untimed
                    ? 'Audio finished. Take as long as you need to check your answers, then submit.'
                    : 'Audio finished. You have 2 minutes left to check your answers.'}
                </p>
              )}
              </div>
            </div>
            <div className={phase === 'review' ? 'grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]' : ''}>
              {phase === 'review' && (
                <aside className="order-2 lg:order-1">
                  <div className="lg:scroll-thin rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto">
                    <p className="eyebrow mb-3">Transcript · Part {unit.n}</p>
                    <Transcript
                      script={(unit as ListeningPart).script}
                      evidence={evidence}
                      testId={testId}
                      part={unit.n}
                      source={`Cam ${book} · Test ${testNo} · Listening ${unit.n}`}
                      vocab={(unit as ListeningPart).vocab}
                      player={audioRef}
                    />
                  </div>
                </aside>
              )}
              <div className="order-1 lg:order-2">
                {phase === 'review' && reviewAttempt && (
                  <ReviewSummary attempt={reviewAttempt} units={units} testId={testId} source={`Cam ${book} · Test ${testNo}`} />
                )}
                {filterBar}
                {visibleGroups(unit).map(g => (
                  <div key={g.from} className={g.image ? '' : narrow}>
                    <GroupView g={g} {...groupProps} locateLabel="Locate in transcript" />
                  </div>
                ))}
                {!isListeningExam && (
                  <div className={narrow}>
                    <UnitPager units={units} idx={unitIdx} setIdx={setUnitIdx} label={unitLabel} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Thanh câu hỏi ---------- */}
      <footer className="flex shrink-0 items-center gap-2 border-t border-line bg-surface px-3 py-2">
        <div className="scroll-thin flex min-w-0 flex-1 gap-1 overflow-x-auto py-0.5">
          {qNums.map(n => {
            const r = results?.[n];
            const isFlag = flagged.includes(n);
            const tone =
              r === true
                ? 'bg-good text-white'
                : r === false
                  ? answered(n)
                    ? 'bg-bad text-white'
                    : 'bg-bad-soft text-bad ring-1 ring-bad ring-inset' // bỏ trống
                  : answered(n)
                    ? 'bg-ink text-paper'
                    : 'bg-surface text-ink-2 ring-1 ring-line-strong ring-inset';
            return (
              <button
                key={n}
                onClick={() => goTo(n)}
                className={`num relative size-8 shrink-0 rounded-md text-[12.5px] font-bold ${tone} ${current === n ? 'outline-2 outline-offset-1 outline-accent' : ''}`}
              >
                {n}
                {isFlag && <span className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-surface bg-ember" />}
              </button>
            );
          })}
        </div>
        {phase === 'doing' && (
          <button
            className={`btn-quiet shrink-0 ${current && flagged.includes(current) ? 'text-ember' : ''}`}
            disabled={!current}
            onClick={() => current && setFlagged(f => (f.includes(current) ? f.filter(x => x !== current) : [...f, current]))}
            title="Flag question for review"
          >
            <Flag size={16} />
            <span className="hidden sm:inline">Flag</span>
          </button>
        )}
      </footer>

      {dictating && <Dictation items={dictating} onClose={() => setDictating(null)} />}

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4" onMouseDown={() => setConfirm(null)}>
          <div className="card w-full max-w-sm p-5" onMouseDown={e => e.stopPropagation()}>
            <SealMascot pose="encourage" size={56} className="mx-auto mb-2" />
            {confirm === 'submit' ? (
              <>
                <p className="font-semibold">
                  Submit with {unanswered} unanswered {unanswered === 1 ? 'question' : 'questions'}?
                </p>
                <p className="mt-1 text-sm text-muted">
                  {tooFew
                    ? `You've only answered ${qNums.length - unanswered}/${qNums.length} questions. Submitting now won't count as completed or extend your streak.`
                    : 'In the real exam, guessing is better than leaving a blank since there is no penalty for wrong answers.'}
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold">Leave this test for now?</p>
                <p className="mt-1 text-sm text-muted">Your answers are saved as a draft. You can pick up where you left off anytime.</p>
              </>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-quiet" onClick={() => setConfirm(null)}>
                Stay
              </button>
              {confirm === 'submit' ? (
                <button className="btn-primary" onClick={submit}>
                  Submit
                </button>
              ) : (
                <button className="btn-primary" onClick={() => router.push(home)}>
                  Leave
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function UnitPager({ units, idx, setIdx, label }: { units: { n: number }[]; idx: number; setIdx: (i: number) => void; label: (u: never) => string }) {
  if (units.length < 2) return null;
  return (
    <div className="mt-2 flex justify-between border-t border-line pt-5">
      <button className="btn-ghost" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>
        ← {idx > 0 ? label(units[idx - 1] as never) : ''}
      </button>
      <button className="btn-ghost" disabled={idx === units.length - 1} onClick={() => setIdx(idx + 1)}>
        {idx < units.length - 1 ? label(units[idx + 1] as never) : ''} →
      </button>
    </div>
  );
}

// ---------- Màn mở đầu ----------

function Intro(p: {
  title: string;
  skill: Skill;
  units: { n: number; title: string; label: string }[];
  count: number;
  mode: 'practice' | 'exam';
  setMode: (m: 'practice' | 'exam') => void;
  focus?: number[];
  drill?: boolean;
  home: string;
  hints: LessonDef[];
  startAt?: number; // phần nghe: audio sẽ được tua sẵn tới đây
  untimed: boolean;
  setUntimed: (v: boolean) => void;
  draft: { answered: number; seconds: number; mode: 'practice' | 'exam'; untimed: boolean; unit?: string; audioAt?: number } | null;
  onStart: (resume: boolean) => void;
  history: HistoryItem[];
}) {
  const reading = p.skill === 'reading';
  const hasDraft = !!p.draft;
  const examTime = reading ? `${p.units.length * 20} min, auto-submits when time is up` : 'Audio plays once — no pausing or rewinding';
  const modes = [
    {
      k: 'practice' as const,
      name: 'Practice',
      desc: reading ? 'Untimed. Highlight text and save words freely.' : 'Replay audio, adjust speed, and pause anytime.',
    },
    { k: 'exam' as const, name: 'Exam', desc: examTime },
  ];
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper p-4">
      <div className="w-full max-w-lg">
        <Link href={p.home} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft size={15} /> {p.drill ? 'Skills' : 'Practice library'}
        </Link>
        <div className="card mt-4 p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow">{p.title}</p>
              <h1 className="mt-2 font-serif text-[28px] leading-tight font-semibold">
                {reading ? 'Reading' : 'Listening'}
                {p.units.length === 1 ? ` · ${p.units[0].label}` : ' · Full test'}
              </h1>
            </div>
            <SealMascot pose={reading ? 'reading' : 'listening'} size={78} className="hidden sm:block" />
          </div>
          <ul className="mt-4 space-y-1.5">
            {p.units.map(u => (
              <li key={u.n} className="flex gap-3 text-[15px]">
                <span className="w-16 shrink-0 text-muted">{u.label}</span>
                <span className="font-serif">{u.title}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-ink-2">
            {p.drill && p.focus?.length
              ? `Type drill: Questions ${p.focus[0]}–${p.focus[p.focus.length - 1]} (${p.count} ${p.count === 1 ? 'question' : 'questions'})`
              : p.focus?.length
                ? `Retry ${p.count} missed ${p.count === 1 ? 'question' : 'questions'}: ${p.focus.join(', ')}`
                : `${p.count} ${p.count === 1 ? 'question' : 'questions'}`}
          </p>
          {!reading && p.focus?.length ? (
            <p className="mt-1 text-sm text-muted">
              {p.startAt === undefined
                ? 'Audio starts from the beginning of the part. Listen until the section for these questions.'
                : p.startAt > 0
                  ? `Audio is queued to ${fmtClock(p.startAt)}, right before these questions. Press play when ready.`
                  : 'These questions appear near the start — listen from the beginning of the part.'}
            </p>
          ) : null}
          {p.hints.length > 0 && (
            <div className="mt-5 rounded-lg border border-dashed border-line-strong px-4 py-3 text-sm">
              <p className="text-ink-2">This section includes question types you haven’t studied yet:</p>
              <ul className="mt-1.5 space-y-1">
                {p.hints.map(h => (
                  <li key={h.slug}>
                    <Link href={`/skills/${h.slug}`} className="font-semibold text-accent hover:underline">
                      {h.title}
                    </Link>
                    <span className="text-muted"> · {h.minutes} min</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!p.focus?.length && (
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {modes.map(m => (
                <button
                  key={m.k}
                  onClick={() => p.setMode(m.k)}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    p.mode === m.k ? 'border-ink bg-ink text-paper' : 'border-line-strong bg-surface hover:bg-sunk'
                  }`}
                >
                  <div className="font-semibold">{m.name}</div>
                  <div className={`mt-1 text-[13px] leading-snug ${p.mode === m.k ? 'text-paper/75' : 'text-muted'}`}>{m.desc}</div>
                </button>
              ))}
            </div>
          )}

          {p.mode === 'exam' && !p.focus?.length && (
            <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-line-strong bg-surface p-3.5 hover:bg-sunk">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-[var(--color-ink)]"
                checked={p.untimed}
                onChange={e => p.setUntimed(e.target.checked)}
              />
              <span>
                <span className="block text-sm font-semibold">No time limit</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-muted">
                  {reading
                    ? 'Exam conditions, but the clock counts up and never auto-submits. Submit whenever you’re ready.'
                    : 'Audio still plays once, but there’s no 2-minute cutoff after it ends. Submit whenever you’re ready.'}{' '}
                  Untimed attempts are graded as usual but don’t count toward your estimated band.
                </span>
              </span>
            </label>
          )}

          {p.draft && (
            <div className="mt-6 rounded-xl border border-ember/30 bg-ember-soft/60 px-4 py-3 text-sm">
              <p className="font-semibold text-ink">Saved progress</p>
              <p className="mt-0.5 text-[13px] text-ink-2">
                {p.draft.answered}/{p.count} answered · {fmtClock(p.draft.seconds)} spent
                {p.draft.unit ? ` · at ${p.draft.unit}` : ''}
                {p.draft.audioAt ? ` · audio at ${fmtClock(p.draft.audioAt)}` : ''}
                {!p.focus?.length ? ` · ${p.draft.mode === 'exam' ? (p.draft.untimed ? 'exam, no time limit' : 'exam') : 'practice'}` : ''}
              </p>
            </div>
          )}

          <div className={`${p.draft ? 'mt-3' : 'mt-6'} flex flex-wrap gap-2`}>
            {hasDraft && (
              <button className="btn-primary" onClick={() => p.onStart(true)}>
                Resume draft
              </button>
            )}
            <button className={hasDraft ? 'btn-ghost' : 'btn-primary'} onClick={() => p.onStart(false)}>
              {hasDraft ? 'Start over' : 'Start'}
            </button>
          </div>
          {p.draft?.mode === 'exam' && !p.focus?.length && (
            <p className="mt-3 text-xs text-muted">Resumed exam attempts are still graded as usual, but won’t count toward your estimated band.</p>
          )}
          {p.history.length > 0 && (
            <div className="mt-6 border-t border-line pt-5">
              <p className="eyebrow mb-2">Your past attempts ({p.history.length})</p>
              <AttemptHistoryList items={p.history} />
            </div>
          )}
          {!reading && (
            <p className="mt-4 text-xs text-muted">Use headphones. In practice mode: Space to play/pause, ← → to skip 5 seconds.</p>
          )}
        </div>
      </div>
    </div>
  );
}
