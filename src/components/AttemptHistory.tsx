'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { History, X } from 'lucide-react';
import { fmtDuration } from '@/lib/dates';
import { fmtWhen, type HistoryItem } from '@/lib/history';

const TONE: Record<HistoryItem['tone'], string> = {
  good: 'bg-good-soft text-good',
  mid: 'bg-ember-soft text-ember',
  bad: 'bg-bad-soft text-bad',
  none: 'bg-sunk text-muted',
};

/** Danh sách mọi lần làm (mới nhất trước). currentId: lần đang xem, được tô và không bấm được. */
export function AttemptHistoryList({
  items,
  currentId,
  limit = 5,
  onPick,
}: {
  items: HistoryItem[];
  currentId?: string;
  limit?: number;
  onPick?: () => void;
}) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, limit);
  return (
    <div>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {shown.map((it, i) => {
          const current = it.id === currentId;
          const body = (
            <>
              <span className="num w-7 shrink-0 text-xs text-muted">#{items.length - i}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{it.title}</span>
                <span className="mt-0.5 block text-xs text-muted">
                  {fmtWhen(it.at)} · {fmtDuration(it.seconds)}
                  {it.tags.length ? ` · ${it.tags.join(' · ')}` : ''}
                </span>
              </span>
              {current && <span className="shrink-0 text-xs font-semibold text-accent">Viewing</span>}
              <span className={`num shrink-0 rounded-md px-2 py-0.5 text-[13px] font-bold ${TONE[it.tone]}`}>{it.score}</span>
            </>
          );
          return (
            <li key={it.id}>
              {current ? (
                <div className="flex items-center gap-3 bg-accent-soft/50 px-3.5 py-2.5">{body}</div>
              ) : (
                <Link href={it.href} onClick={onPick} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-sunk/60">
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {items.length > limit && (
        <button className="mt-2 text-xs font-semibold text-accent hover:underline" onClick={() => setAll(v => !v)}>
          {all ? 'Show fewer' : `Show all ${items.length} attempts`}
        </button>
      )}
    </div>
  );
}

/** Nút "History (n)" mở hộp thoại liệt kê mọi lần làm; dùng ở màn xem lại bài. */
export function AttemptHistoryButton({ items, currentId, label = 'History' }: { items: HistoryItem[]; currentId?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (items.length < 2) return null; // chỉ có lần đang xem thì không cần
  return (
    <>
      <button className="btn-quiet whitespace-nowrap" onClick={() => setOpen(true)} title="All attempts on this test">
        <History size={16} />
        <span className="hidden sm:inline">
          {label} ({items.length})
        </span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4" onMouseDown={() => setOpen(false)}>
          <div className="card flex max-h-[85dvh] w-full max-w-lg flex-col p-5" onMouseDown={e => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="font-semibold">All attempts ({items.length})</p>
              <button className="btn-quiet px-2" onClick={() => setOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="scroll-thin min-h-0 overflow-y-auto">
              <AttemptHistoryList items={items} currentId={currentId} limit={items.length} onPick={() => setOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
