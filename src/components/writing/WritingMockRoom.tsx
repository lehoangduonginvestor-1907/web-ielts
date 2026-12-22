'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Clock, FileText, PenTool, X, ZoomIn } from 'lucide-react';
import type { WritingAttempt, WritingMockDraft, WritingTaskType } from '@/lib/types';
import { deleteWritingDraft, logSeconds, recordWritingAttempt, saveWritingDraft, useStore } from '@/lib/store';
import { WRITING_PROMPTS, findWritingPrompt } from '@/lib/writingPrompts';
import { MOCK_DRAFT_KEY, MOCK_SECONDS, MOCK_T1_HINT_SECONDS, mockAttempts, mockPairs, mockWritingBand } from '@/lib/writingMock';
import { fmtBand } from '@/lib/band';
import { fmtClock, fmtDuration } from '@/lib/dates';
import { MascotLoading, SealMascot } from '../Mascots';

type Phase = 'intro' | 'writing' | 'done';

const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const paragraphs = (s: string) => {
  const n = s.split(/\n\s*\n/).filter(Boolean).length;
  return `${n} ${n === 1 ? 'paragraph' : 'paragraphs'}`;
};
const TASK_LABEL: Record<WritingTaskType, string> = { task1: 'Task 1', task2: 'Task 2' };

export default function WritingMockRoom({ mockId }: { mockId?: string }) {
  const store = useStore();
  const router = useRouter();
  const pairs = useMemo(() => mockPairs(WRITING_PROMPTS), []);
  const t1Options = useMemo(() => WRITING_PROMPTS.filter(p => p.task === 'task1'), []);
  const t2Options = useMemo(() => WRITING_PROMPTS.filter(p => p.task === 'task2'), []);

  const [phase, setPhase] = useState<Phase>(mockId ? 'done' : 'intro');
  const [doneId, setDoneId] = useState<string | null>(mockId ?? null);
  const [seenMock, setSeenMock] = useState(mockId);
  if (mockId !== seenMock) {
    setSeenMock(mockId);
    if (mockId) {
      setDoneId(mockId);
      setPhase('done');
    }
  }

  // Chọn đề: mặc định cặp Cambridge đầu tiên chưa làm thi 60 phút
  const [t1, setT1] = useState<string | null>(null);
  const [t2, setT2] = useState<string | null>(null);
  const usedPairs = new Set((store?.writingAttempts ?? []).filter(a => a.mockId).map(a => a.promptId));
  const fallbackPair = pairs.find(p => !usedPairs.has(p.t1) && !usedPairs.has(p.t2)) ?? pairs[0];
  const t1Id = t1 ?? fallbackPair?.t1 ?? t1Options[0]?.id;
  const t2Id = t2 ?? fallbackPair?.t2 ?? t2Options[0]?.id;

  const [untimed, setUntimed] = useState(false);
  const [tab, setTab] = useState<WritingTaskType>('task1');
  const [text1, setText1] = useState('');
  const [text2, setText2] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [split, setSplit] = useState({ s1: 0, s2: 0 });
  const [startedAt, setStartedAt] = useState(0);
  const [zoomChart, setZoomChart] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const submitted = useRef(false); // chặn nộp hai lần (bấm nút + hết giờ cùng lúc)
  const tabRef = useRef<WritingTaskType>('task1');
  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);

  const p1 = t1Id ? findWritingPrompt(t1Id) : undefined;
  const p2 = t2Id ? findWritingPrompt(t2Id) : undefined;
  const draft = store?.writingDrafts?.[MOCK_DRAFT_KEY];
  const mockDraft = draft?.mock;
  const hasDraft = !!draft && !!mockDraft && (draft.text.trim().length > 0 || mockDraft.text2.trim().length > 0);

  const limit = untimed ? null : MOCK_SECONDS;
  const remaining = limit !== null ? Math.max(0, limit - seconds) : null;
  const wc1 = countWords(text1);
  const wc2 = countWords(text2);

  // Đồng hồ chung; thời gian từng Task tính theo tab đang mở.
  // Máy ngủ / tab bị treo lâu: thi có giờ thì hạn chót vẫn tính theo giờ thật nhưng không quá 60 phút,
  // đếm lên (không giới hạn) thì bỏ qua khoảng vắng; phút học ghi tối đa 2 phút cho mỗi lần nhảy.
  useEffect(() => {
    if (phase !== 'writing') return;
    let unlogged = 0;
    let acc = seconds;
    let wall = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const raw = Math.max(0, Math.floor((now - wall) / 1000));
      if (!raw) return;
      wall += raw * 1000;
      const step = untimed ? Math.min(raw, 120) : Math.min(raw, Math.max(0, MOCK_SECONDS - acc));
      acc += step;
      setSeconds(acc);
      if (step) setSplit(s => (tabRef.current === 'task1' ? { ...s, s1: s.s1 + step } : { ...s, s2: s.s2 + step }));
      unlogged += Math.min(step, 120);
      if (unlogged >= 30) {
        logSeconds(unlogged);
        unlogged = 0;
      }
    }, 1000);
    return () => {
      clearInterval(id);
      if (unlogged > 0) logSeconds(unlogged);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Lưu nháp: sau 0,6 giây ngừng gõ, và ngay khi rời trang / chuyển tab trình duyệt
  const latestDraft = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (phase !== 'writing' || !t1Id || !t2Id) {
      latestDraft.current = null;
      return;
    }
    const mock: WritingMockDraft = { t1: t1Id, t2: t2Id, text2, tab, s1: split.s1, s2: split.s2 };
    const write = () =>
      saveWritingDraft({ promptId: MOCK_DRAFT_KEY, mode: 'exam', text: text1, stepTexts: [], seconds, startedAt, mock, ...(untimed ? { untimed: true } : {}) });
    latestDraft.current = write;
    const t = setTimeout(() => latestDraft.current?.(), 600);
    return () => clearTimeout(t);
  }, [phase, t1Id, t2Id, text1, text2, tab, split, seconds, startedAt, untimed]);
  useEffect(() => {
    const saveNow = () => latestDraft.current?.();
    const onVis = () => document.visibilityState === 'hidden' && saveNow();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', saveNow);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', saveNow);
      saveNow();
    };
  }, []);

  const start = (resume: boolean) => {
    submitted.current = false;
    setNotice(null);
    if (resume && draft && mockDraft) {
      setT1(mockDraft.t1);
      setT2(mockDraft.t2);
      setText1(draft.text);
      setText2(mockDraft.text2);
      setTab(mockDraft.tab);
      setSplit({ s1: mockDraft.s1, s2: mockDraft.s2 });
      setSeconds(draft.seconds);
      setStartedAt(draft.startedAt);
      setUntimed(!!draft.untimed);
    } else {
      if (!t1Id || !t2Id) return;
      setT1(t1Id);
      setT2(t2Id);
      setText1('');
      setText2('');
      setTab('task1');
      setSplit({ s1: 0, s2: 0 });
      setSeconds(0);
      setStartedAt(Date.now());
    }
    setPhase('writing');
  };

  const submit = useCallback(() => {
    if (!p1 || !p2 || submitted.current) return;
    submitted.current = true;
    latestDraft.current = null; // không ghi lại nháp sau khi đã nộp
    const id = `m${Date.now().toString(36)}`;
    const now = Date.now();
    const make = (task: WritingTaskType, text: string, secs: number): WritingAttempt | null => {
      const body = text.trim();
      if (!body) return null;
      const prompt = task === 'task1' ? p1 : p2;
      return {
        id: `w${now.toString(36)}${task === 'task1' ? 'a' : 'b'}`,
        promptId: prompt.id,
        task,
        mode: 'exam',
        startedAt: startedAt || now,
        finishedAt: now,
        seconds: secs,
        text: body,
        wordCount: countWords(body),
        mockId: id,
        ...(untimed ? { untimed: true } : {}),
      };
    };
    const list = [make('task1', text1, split.s1), make('task2', text2, split.s2)].filter((x): x is WritingAttempt => !!x);
    if (!list.length) {
      submitted.current = false;
      return;
    }
    recordWritingAttempt(list, MOCK_DRAFT_KEY);
    setDoneId(id);
    setPhase('done');
    router.replace(`/writing/mock?id=${id}`, { scroll: false });
  }, [p1, p2, startedAt, text1, text2, split, untimed, router]);

  // Hết 60 phút: nộp cả hai bài
  useEffect(() => {
    if (phase !== 'writing' || remaining === null || remaining > 0) return;
    const t = setTimeout(() => {
      if (text1.trim() || text2.trim()) return submit();
      latestDraft.current = null;
      deleteWritingDraft(MOCK_DRAFT_KEY);
      setNotice('Time’s up. Both tasks were blank, so nothing was submitted.');
      setPhase('intro');
    }, 0);
    return () => clearTimeout(t);
  }, [phase, remaining, text1, text2, submit]);

  // Phóng to biểu đồ: Esc để đóng
  useEffect(() => {
    if (!zoomChart) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setZoomChart(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomChart]);

  if (!store) return <MascotLoading character="seal" label="Seal is setting up the exam room…" />;

  // ---------- Kết quả ----------
  if (phase === 'done') {
    const { t1: a1, t2: a2 } = doneId ? mockAttempts(store.writingAttempts ?? [], doneId) : { t1: undefined, t2: undefined };
    const b1 = a1?.feedback?.scores.overall;
    const b2 = a2?.feedback?.scores.overall;
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper p-4">
        <div className="w-full max-w-2xl">
          <Link href="/writing" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
            <ArrowLeft size={15} /> Writing
          </Link>
          <div className="card mt-4 p-6 sm:p-8">
            <p className="eyebrow text-accent">Full Writing test · 60 min</p>
            {!a1 && !a2 ? (
              <p className="mt-3 text-sm text-muted">This test wasn’t found on this device.</p>
            ) : (
              <>
                <h1 className="mt-1.5 font-serif text-[26px] leading-tight font-semibold">
                  {b1 !== undefined && b2 !== undefined
                    ? `Writing band ${fmtBand(mockWritingBand(b1, b2))}`
                    : (!a1 || !a2) && (b1 !== undefined || b2 !== undefined)
                      ? 'One task graded, one left blank'
                      : 'Submitted. Now grade each task'}
                </h1>
                <p className="mt-2 text-sm text-ink-2">
                  {b1 !== undefined && b2 !== undefined
                    ? 'Task 2 counts twice as much as Task 1, as in the real test.'
                    : !a1 || !a2
                      ? 'Only one task was submitted, so there’s no combined Writing band for this test. Open the task below for its own report.'
                      : 'Each task has its own report. Open one, grade it with Gemini as usual, then come back here for the combined Writing band.'}
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {([
                    ['task1', a1],
                    ['task2', a2],
                  ] as const).map(([task, a]) => {
                    const p = a ? findWritingPrompt(a.promptId) : undefined;
                    const band = a?.feedback?.scores.overall;
                    return a ? (
                      <Link key={task} href={`/writing/${a.promptId}?attempt=${a.id}`} className="card flex flex-col p-4 transition-colors hover:border-accent">
                        <span className="eyebrow">{TASK_LABEL[task]}{task === 'task2' ? ' · counts double' : ''}</span>
                        <span className="mt-1 text-sm font-semibold">{p?.title ?? a.promptId}</span>
                        <span className="num mt-1 text-xs text-muted">
                          {a.wordCount} words · {fmtDuration(a.seconds)}
                        </span>
                        <span className={`num mt-3 text-lg font-bold ${band !== undefined ? 'text-accent' : 'text-muted'}`}>
                          {band !== undefined ? `Band ${fmtBand(band)}` : 'Not graded yet'}
                        </span>
                        <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                          {band !== undefined ? 'Open report' : 'Grade this task'} <ArrowRight size={13} />
                        </span>
                      </Link>
                    ) : (
                      <div key={task} className="rounded-xl border border-dashed border-line-strong p-4 text-sm text-muted">
                        <span className="eyebrow">{TASK_LABEL[task]}</span>
                        <p className="mt-1">Left blank, so there’s nothing to grade. In the real test a blank task scores 0.</p>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
              <button
                className="btn-ghost"
                onClick={() => {
                  setDoneId(null);
                  setT1(null);
                  setT2(null);
                  setPhase('intro');
                  router.replace('/writing/mock', { scroll: false });
                }}
              >
                New 60-minute test
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Mở đầu ----------
  if (phase === 'intro') {
    const d1 = mockDraft ? findWritingPrompt(mockDraft.t1) : undefined;
    const d2 = mockDraft ? findWritingPrompt(mockDraft.t2) : undefined;
    const pairKey = pairs.find(p => p.t1 === t1Id && p.t2 === t2Id)?.key ?? 'custom';
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper p-4">
        <div className="w-full max-w-2xl">
          <Link href="/writing" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
            <ArrowLeft size={15} /> Writing
          </Link>
          <div className="card mt-4 p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow text-accent">Full Writing test</p>
                <h1 className="mt-1.5 font-serif text-[26px] leading-tight font-semibold">Task 1 + Task 2 in 60 minutes</h1>
              </div>
              <SealMascot pose="writing" size={66} className="hidden sm:block" />
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-2">
              One shared clock, like the real exam. Switch between the tasks whenever you like; each keeps its own draft. When time runs out both
              are submitted, and each gets its own report. Aim for about 20 minutes on Task 1 and 40 on Task 2. No hints or vocabulary are shown.
            </p>

            <label className="mt-5 block text-sm font-semibold">
              Test
              <select
                className="field mt-1.5"
                value={pairKey}
                onChange={e => {
                  const p = pairs.find(x => x.key === e.target.value);
                  if (p) {
                    setT1(p.t1);
                    setT2(p.t2);
                  }
                }}
              >
                {pairs.map(p => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
                {pairKey === 'custom' && <option value="custom">Custom pair</option>}
              </select>
            </label>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-ink-2">
                Task 1
                <select className="field mt-1 text-sm" value={t1Id} onChange={e => setT1(e.target.value)}>
                  {t1Options.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-semibold text-ink-2">
                Task 2
                <select className="field mt-1 text-sm" value={t2Id} onChange={e => setT2(e.target.value)}>
                  {t2Options.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-line-strong bg-surface p-3.5 hover:bg-sunk">
              <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--color-ink)]" checked={untimed} onChange={e => setUntimed(e.target.checked)} />
              <span>
                <span className="block text-sm font-semibold">No time limit</span>
                <span className="mt-0.5 block text-xs leading-snug text-muted">The clock counts up and nothing is submitted automatically.</span>
              </span>
            </label>

            {notice && <p className="mt-6 rounded-xl border border-line bg-sunk px-4 py-3 text-[13px] text-ink-2">{notice}</p>}
            {hasDraft && draft && mockDraft && (
              <p className="mt-6 rounded-xl border border-ember/30 bg-ember-soft/60 px-4 py-3 text-[13px] text-ink-2">
                <span className="font-semibold text-ink">Unfinished test</span> · {d1?.title ?? 'Task 1'} + {d2?.title ?? 'Task 2'} · {countWords(draft.text)} +{' '}
                {countWords(mockDraft.text2)} words · {fmtClock(draft.seconds)} used
              </p>
            )}
            <div className={`${hasDraft ? 'mt-3' : 'mt-6'} flex flex-wrap gap-2`}>
              {hasDraft && (
                <button className="btn-primary" onClick={() => start(true)}>
                  Resume test
                </button>
              )}
              <button
                className={hasDraft ? 'btn-ghost' : 'btn-primary'}
                disabled={!p1 || !p2}
                onClick={() => {
                  if (hasDraft && !window.confirm('Start a new test? Your unfinished 60-minute test will be discarded.')) return;
                  start(false);
                }}
              >
                {hasDraft ? 'Start a new test' : 'Start the 60-minute test'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Đang thi ----------
  const prompt = tab === 'task1' ? p1 : p2;
  const text = tab === 'task1' ? text1 : text2;
  const setText = tab === 'task1' ? setText1 : setText2;
  const overT1 = tab === 'task1' && split.s1 > MOCK_T1_HINT_SECONDS;
  if (!p1 || !p2 || !prompt) return null;

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2 sm:gap-3 sm:px-5">
        <Link href="/writing" className="btn-quiet" aria-label="Back">
          <ArrowLeft size={18} />
        </Link>
        <div role="tablist" aria-label="Task" className="inline-flex rounded-lg border border-line-strong bg-surface p-1">
          {(['task1', 'task2'] as const).map(t => {
            const p = t === 'task1' ? p1 : p2;
            const w = t === 'task1' ? wc1 : wc2;
            return (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
                  tab === t ? 'bg-ink text-paper' : 'text-ink-2 hover:text-ink'
                }`}
              >
                {t === 'task1' ? <FileText size={14} /> : <PenTool size={14} />}
                {TASK_LABEL[t]}
                <span className={`num text-xs font-medium ${tab === t ? 'text-paper/75' : w >= p.minWords ? 'text-good' : 'text-muted'}`}>
                  {w}/{p.minWords}
                </span>
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <span
            className={`num flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${
              remaining !== null && remaining < 300 ? 'bg-bad-soft text-bad' : 'text-ink-2'
            }`}
          >
            <Clock size={13} />
            {remaining !== null ? fmtClock(remaining) : fmtClock(seconds)}
          </span>
          <button
            className="btn-primary whitespace-nowrap"
            disabled={wc1 + wc2 < 20}
            onClick={() => {
              const short = [wc1 < p1.minWords ? 'Task 1' : null, wc2 < p2.minWords ? 'Task 2' : null].filter(Boolean);
              const msg = short.length ? `${short.join(' and ')} ${short.length > 1 ? 'are' : 'is'} under the word minimum. Submit both tasks now?` : 'Submit both tasks now?';
              if (window.confirm(msg)) submit();
            }}
          >
            Submit both
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)]">
        <aside className="scroll-thin min-h-0 overflow-y-auto border-b border-line bg-surface p-5 lg:border-r lg:border-b-0 sm:p-7">
          <div className="mx-auto max-w-xl space-y-5">
            <div>
              <p className="eyebrow">
                {TASK_LABEL[tab]} · {prompt.categoryLabel} · at least {prompt.minWords} words
              </p>
              <p className="mt-2 font-serif text-[16px] leading-relaxed whitespace-pre-line text-ink">{prompt.prompt}</p>
            </div>
            {prompt.chartSvg && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="eyebrow">Chart / Diagram</span>
                  <button onClick={() => setZoomChart(true)} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                    <ZoomIn size={13} /> Zoom in
                  </button>
                </div>
                <div
                  className="cursor-zoom-in overflow-hidden rounded-xl border border-line bg-paper p-2"
                  onClick={() => setZoomChart(true)}
                  dangerouslySetInnerHTML={{ __html: prompt.chartSvg }}
                />
              </div>
            )}
            <p className="num text-xs text-muted">
              Time so far · Task 1 {fmtClock(split.s1)} · Task 2 {fmtClock(split.s2)}
            </p>
            {overT1 && (
              <p className="rounded-lg bg-ember-soft px-3 py-2 text-xs font-medium text-ember">
                You’ve spent over 20 minutes on Task 1. Task 2 is worth twice as much, so consider moving on.
              </p>
            )}
          </div>
        </aside>
        <section className="scroll-thin min-h-0 overflow-y-auto p-5 sm:p-7">
          <div className="card mx-auto max-w-2xl p-4 sm:p-5">
            <div className="mb-2 text-xs text-muted">
              {TASK_LABEL[tab]} · {paragraphs(text)}
            </div>
            <textarea
              key={tab}
              className="field min-h-[62dvh] resize-y font-serif text-[16.5px] leading-[1.8]"
              placeholder={`Write your ${TASK_LABEL[tab]} answer here… Separate paragraphs by pressing Enter twice.`}
              value={text}
              onChange={e => setText(e.target.value)}
              spellCheck={false}
              autoFocus
            />
          </div>
        </section>
      </div>

      {zoomChart && prompt.chartSvg && (
        <div
          className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-ink/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Chart, enlarged"
          onClick={() => setZoomChart(false)}
        >
          <button
            autoFocus
            className="absolute top-4 right-4 rounded-full bg-surface p-2 text-ink shadow"
            aria-label="Close chart (Esc)"
            onClick={() => setZoomChart(false)}
          >
            <X size={18} />
          </button>
          <div className="w-full max-w-4xl rounded-xl bg-white p-3" dangerouslySetInnerHTML={{ __html: prompt.chartSvg }} />
        </div>
      )}
    </div>
  );
}
