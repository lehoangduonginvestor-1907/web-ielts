'use client';

import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { SpeakingMode, SpeakingTopic } from '@/lib/types';
import { addWord, hasWord, useStore } from '@/lib/store';

/** Cụm từ của chủ đề và gợi ý lập dàn ý Part 2. Gập sẵn: ai muốn tự nói trước thì không bị lộ. */
export default function TopicPrep({ topic, mode }: { topic: SpeakingTopic; mode: SpeakingMode }) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  if (!store) return null;
  const showPart2 = mode === 'part2' || mode === 'full';

  return (
    <div className="rounded-xl border border-line bg-paper/70 p-4">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between text-left text-sm font-semibold"
      >
        <span className="flex items-center gap-2">
          <BookOpen size={15} className="text-accent" /> Useful expressions ({topic.usefulVocab.length})
          {showPart2 && ' & Part 2 planning tips'}
        </span>
        <span className="text-xs text-muted">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-4 border-t border-line pt-3">
          <ul className="space-y-2.5 text-sm">
            {topic.usefulVocab.map(v => (
              <li key={v.word} className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-serif font-semibold text-ink">{v.word}</span>{' '}
                  <span className="text-xs text-muted italic">({v.pos})</span>
                  <p className="text-xs text-ink-2">{v.vi}</p>
                  <p className="mt-0.5 font-serif text-xs text-muted italic">“{v.context}”</p>
                </div>
                {hasWord(store, v.word) ? (
                  <span className="shrink-0 text-xs text-good">Saved</span>
                ) : (
                  <button
                    type="button"
                    className="shrink-0 text-xs font-semibold text-accent hover:underline"
                    onClick={() => addWord({ word: v.word, vi: v.vi, pos: v.pos, context: v.context, source: `Speaking · ${topic.title}` })}
                  >
                    + Save word
                  </button>
                )}
              </li>
            ))}
          </ul>
          {showPart2 && (
            <div>
              <p className="text-xs font-semibold text-ink-2">Planning your Part 2 talk</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-ink-2">
                {topic.part2.prepHintsVi.map(h => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
