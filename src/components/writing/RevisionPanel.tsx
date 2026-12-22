'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, CircleDot, GitCompareArrows, PenLine } from 'lucide-react';
import type { WritingAttempt, WritingSentenceFix } from '@/lib/types';
import { diffWords, fixStatus, type FixStatus } from '@/lib/revision';
import { fmtBand } from '@/lib/band';

const CRITERION_NAME: Record<WritingSentenceFix['criterion'], string> = { task: 'Task', cc: 'Coherence', lr: 'Lexical', gra: 'Grammar' };

const STATUS: Record<FixStatus, { label: string; cls: string }> = {
  applied: { label: 'Fixed', cls: 'bg-good-soft text-good' },
  changed: { label: 'Rewritten', cls: 'bg-accent-soft text-accent-2' },
  still: { label: 'Still there', cls: 'bg-ember-soft text-ember' },
};

/** Danh sách câu cần sửa của bản trước, kèm trạng thái so với bài đang viết / bản mới. */
export function FixChecklist({ fixes, text, title }: { fixes: WritingSentenceFix[]; text: string; title: string }) {
  const rows = useMemo(() => fixes.map(f => ({ f, st: fixStatus(f, text) })), [fixes, text]);
  if (!fixes.length) return null;
  const done = rows.filter(r => r.st !== 'still').length;
  return (
    <div className="rounded-xl border border-line bg-paper/70 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">{title}</p>
        <span className={`num text-xs font-bold ${done === rows.length ? 'text-good' : 'text-muted'}`}>
          {done}/{rows.length} dealt with
        </span>
      </div>
      <ul className="mt-3 space-y-2.5 border-t border-line pt-3">
        {rows.map(({ f, st }, i) => (
          <li key={i} className="text-[13px] leading-snug">
            <div className="flex items-center gap-1.5">
              <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${STATUS[st].cls}`}>
                {st === 'still' ? <CircleDot size={11} className="mr-0.5 inline" /> : <Check size={11} className="mr-0.5 inline" />}
                {STATUS[st].label}
              </span>
              <span className="rounded bg-sunk px-1.5 py-0.5 text-[11px] font-semibold text-ink-2">{CRITERION_NAME[f.criterion]}</span>
              {f.errorPattern && <span className="truncate text-[11px] text-ember">{f.errorPattern}</span>}
            </div>
            <p className={`mt-1 font-serif ${st === 'still' ? 'text-ink' : 'text-muted line-through decoration-1'}`}>{f.original}</p>
            {st === 'still' && <p className="mt-0.5 font-serif text-good">→ {f.improved}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Bản sửa: so điểm với bản trước, lỗi nào đã xử lý, và những chỗ đã đổi. */
export function RevisionCompare({ attempt, parent, version, promptId }: { attempt: WritingAttempt; parent?: WritingAttempt; version: number; promptId: string }) {
  const [showDiff, setShowDiff] = useState(false);
  const diff = useMemo(() => (parent && showDiff ? diffWords(parent.text, attempt.text) : []), [parent, attempt.text, showDiff]);

  if (!parent) {
    return (
      <div className="card p-5 text-sm text-ink-2">
        <p className="eyebrow">Revision v{version}</p>
        <p className="mt-1">The earlier version of this essay isn’t on this device, so the two can’t be compared.</p>
      </div>
    );
  }

  const a = parent.feedback?.scores;
  const b = attempt.feedback?.scores;
  const crit: [string, keyof NonNullable<typeof a>][] = [
    ['Overall', 'overall'],
    ['Task', 'task'],
    ['Coherence', 'cc'],
    ['Lexical', 'lr'],
    ['Grammar', 'gra'],
  ];

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 p-5 pb-3 sm:px-6">
        <div>
          <p className="eyebrow text-accent">Revision v{version}</p>
          <p className="mt-0.5 text-xs text-muted">
            Rewritten from{' '}
            <Link href={`/writing/${promptId}?attempt=${parent.id}`} className="font-semibold text-accent hover:underline">
              v{version - 1}
            </Link>{' '}
            · {parent.wordCount} → {attempt.wordCount} words
          </p>
        </div>
        <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => setShowDiff(s => !s)}>
          <GitCompareArrows size={14} /> {showDiff ? 'Hide changes' : 'Show changes'}
        </button>
      </div>

      {a && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-2 px-5 pb-4 sm:px-6">
          {crit.map(([label, k]) => {
            const d = b ? b[k] - a[k] : null;
            return (
              <div key={k} className="rounded-lg border border-line bg-paper/70 px-1 py-2 text-center">
                <div className="text-[10.5px] font-medium text-muted">{label}</div>
                <div className="num mt-0.5 font-serif text-[15px] font-bold whitespace-nowrap text-ink">
                  {fmtBand(a[k])}
                  {b && (
                    <>
                      <span className="mx-0.5 text-muted">→</span>
                      {fmtBand(b[k])}
                    </>
                  )}
                </div>
                {d !== null && d !== 0 && (
                  <div className={`num text-[11px] font-bold ${d > 0 ? 'text-good' : 'text-bad'}`}>
                    {d > 0 ? '+' : ''}
                    {d}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {a && !b && <p className="-mt-2 px-5 pb-4 text-xs text-muted sm:px-6">Grade this version with Gemini to see how the scores moved.</p>}

      {showDiff && (
        <div className="border-t border-line bg-paper/50 px-5 py-4 sm:px-6">
          <p className="mb-2 text-[11px] text-muted">
            <span className="rounded bg-good-soft px-1 text-good">added</span> · <span className="text-bad line-through">removed</span>
          </p>
          <div className="font-serif text-[15px] leading-[1.85] whitespace-pre-line">
            {diff.map((s, i) =>
              s.kind === 'same' ? (
                <span key={i}>{s.text}</span>
              ) : s.kind === 'add' ? (
                <ins key={i} className="rounded-sm bg-good-soft text-good no-underline">
                  {s.text}
                </ins>
              ) : (
                <del key={i} className="text-bad/80 decoration-1">
                  {s.text}
                </del>
              ),
            )}
          </div>
        </div>
      )}

      {parent.feedback && (
        <div className="border-t border-line p-4 sm:px-6">
          <FixChecklist fixes={parent.feedback.sentenceFixes} text={attempt.text} title={`Fixes from v${version - 1}`} />
        </div>
      )}
    </div>
  );
}

/** Bài này đã có bản sửa: dẫn sang bản mới nhất. */
export function RevisedLink({ child, version, promptId }: { child: WritingAttempt; version: number; promptId: string }) {
  return (
    <Link
      href={`/writing/${promptId}?attempt=${child.id}`}
      className="card flex items-center gap-3 p-4 text-sm transition-colors hover:border-accent"
    >
      <PenLine size={16} className="shrink-0 text-accent" />
      <span className="flex-1">
        You revised this essay. <span className="font-semibold">Open v{version}</span>
        {child.feedback ? ` · band ${fmtBand(child.feedback.scores.overall)}` : ' · not graded yet'}
      </span>
      <ArrowRight size={15} className="text-muted" />
    </Link>
  );
}
