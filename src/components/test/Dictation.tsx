'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Headphones, RotateCcw, X } from 'lucide-react';
import { logSeconds } from '@/lib/store';
import { compareDictation, type DictOp } from '@/lib/dictation';

export interface DictationItem {
  n: number; // số câu hỏi
  audio: string; // đường dẫn /api/audio/...
  start: number;
  end: number;
  text: string; // câu dẫn chứng trong transcript
}

// Chép chính tả câu dẫn chứng của các câu nghe sai: nghe lại đúng đoạn đó, gõ những gì nghe được, so với transcript.
export default function Dictation({ items, onClose }: { items: DictationItem[]; onClose: () => void }) {
  const [idx, setIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState(false);
  const [slow, setSlow] = useState(false);
  const [plays, setPlays] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);
  const stopAt = useRef(0);
  const opened = useRef(0);
  const item = items[idx];

  // Tính thời gian luyện vào phút học trong ngày
  useEffect(() => {
    const t0 = Date.now();
    opened.current = t0;
    return () => logSeconds((Date.now() - t0) / 1000);
  }, []);

  const play = () => {
    const el = audio.current;
    if (!el || !item) return;
    stopAt.current = item.end + 0.35;
    el.playbackRate = slow ? 0.75 : 1;
    const go = () => {
      el.currentTime = Math.max(0, item.start - 0.3);
      void el.play();
    };
    if (el.readyState < 1) el.addEventListener('loadedmetadata', go, { once: true });
    else go();
    setPlays(p => p + 1);
  };

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    let id = 0;
    const tick = () => {
      if (!el.paused && el.currentTime >= stopAt.current) el.pause();
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [idx]);

  if (!item) return null;
  const res = checked ? compareDictation(item.text, typed) : null;

  const next = () => {
    audio.current?.pause();
    setIdx(i => i + 1);
    setTyped('');
    setChecked(false);
    setPlays(0);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" onMouseDown={onClose}>
      <div
        className="card w-full max-w-xl p-5 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={`Dictation for question ${item.n}`}
        onMouseDown={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow">
            Dictation · Q{item.n} · {idx + 1}/{items.length}
          </p>
          <button className="btn-quiet -mr-2" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <p className="mt-2 text-sm text-ink-2">Listen to the clip containing the answer you missed and type what you hear as closely as you can. Replay it as many times as you need. Ctrl+Enter checks it.</p>
        <audio ref={audio} src={item.audio} preload="metadata" />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button className="btn-primary" onClick={play}>
            <Headphones size={16} /> {plays ? 'Replay' : 'Play'}
          </button>
          <label className="flex items-center gap-1.5 text-sm text-ink-2">
            <input type="checkbox" checked={slow} onChange={e => setSlow(e.target.checked)} /> Slow (0.75×)
          </label>
          {plays > 0 && (
            <span className="num ml-auto text-xs text-muted">
              played {plays} {plays === 1 ? 'time' : 'times'}
            </span>
          )}
        </div>
        <textarea
          className="field mt-3 min-h-24 font-serif text-[16px] leading-relaxed"
          value={typed}
          onChange={e => setTyped(e.target.value)}
          disabled={checked}
          placeholder="Type what you hear…"
          spellCheck={false}
          autoFocus
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && typed.trim()) setChecked(true);
          }}
        />
        {res && (
          <div className="mt-3 rounded-lg border border-line bg-paper/70 p-3">
            <p className="font-serif text-[16px] leading-loose">
              {res.ops.map((o, k) => (
                <OpWord key={k} o={o} />
              ))}
            </p>
            <p className="num mt-2 text-sm text-ink-2">
              {res.ok}/{res.total} words correct
              {res.wrong > 0 && <> · <span className="font-semibold text-bad">{res.wrong} misheard</span></>}
              {res.missing > 0 && <> · <span className="font-semibold text-ember">{res.missing} missing</span></>}
              {res.extra > 0 && <> · <span className="font-semibold text-muted">{res.extra} extra</span></>}
            </p>
            {res.ok < res.total || res.extra > 0 ? (
              <p className="mt-1 text-xs text-muted">
                <span className="text-bad">Red</span>: you wrote something else (your version is crossed out above it) ·{' '}
                <span className="text-ember">dashed</span>: you missed it · <span className="line-through">grey</span>: not in the audio. Replay and listen for those.
              </p>
            ) : (
              <p className="mt-1 text-xs font-semibold text-good">Perfect — every word matched.</p>
            )}
          </div>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {!checked ? (
            <button className="btn-ghost" disabled={!typed.trim()} onClick={() => setChecked(true)}>
              <Check size={16} /> Check transcript
            </button>
          ) : (
            <button
              className="btn-ghost"
              onClick={() => {
                setChecked(false);
                setTyped('');
              }}
            >
              <RotateCcw size={15} /> Try again
            </button>
          )}
          {idx + 1 < items.length ? (
            <button className="btn-primary" onClick={next}>
              Next <ArrowRight size={15} />
            </button>
          ) : (
            <button className="btn-primary" onClick={onClose}>
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function OpWord({ o }: { o: DictOp }) {
  if (o.kind === 'ok') return <span className="text-good">{o.word} </span>;
  if (o.kind === 'missing')
    return (
      <span className="rounded-sm border-b-2 border-dashed border-ember px-0.5 font-semibold text-ember" title="Missed">
        <span className="sr-only">(missed: </span>
        {o.word}
        <span className="sr-only">)</span>{' '}
      </span>
    );
  if (o.kind === 'extra')
    return (
      <del className="text-muted decoration-1" title="Not in the audio">
        <span className="sr-only">(extra: </span>
        {o.typed}
        <span className="sr-only">)</span>{' '}
      </del>
    );
  return (
    <span className="inline-flex flex-col items-start align-bottom leading-tight" title={`You wrote “${o.typed}”`}>
      <span className="sr-only">(you wrote </span>
      <del className="text-[11px] text-muted">{o.typed}</del>
      <span className="sr-only">, should be </span>
      <span className="font-semibold text-bad underline decoration-bad/60 underline-offset-2">{o.word}&nbsp;</span>
      <span className="sr-only">)</span>
    </span>
  );
}
