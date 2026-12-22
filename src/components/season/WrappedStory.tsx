'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import type { Store } from '@/lib/types';
import { fmtBand } from '@/lib/band';
import { dayKey, daysBetween, weekdayName } from '@/lib/dates';
import { lessonFor } from '@/lib/skills';
import { useStore } from '@/lib/store';
import { useSeason } from '@/lib/useSeason';
import { computeWrapped, type DayPart, type Wrapped } from '@/lib/wrapped';
import { Flame } from '../Flame';
import { HedgehogMascot, MascotDuo, MascotLoading, SealMascot, type SealPose } from '../Mascots';
import { Snow, WinterScene } from './Scene';

interface Slide {
  key: string;
  tone: 'night' | 'berry' | 'frost' | 'cream' | 'gold' | 'pine';
  body: ReactNode;
}

const n = (v: number, one: string, many = `${one}s`) => `${v.toLocaleString('en-GB')} ${v === 1 ? one : many}`;

function longDate(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
}

/** Thời gian học, đủ lớn thì đổi sang giờ. */
function timeParts(minutes: number): [string, string] {
  if (minutes < 60) return [`${minutes}`, minutes === 1 ? 'minute' : 'minutes'];
  const h = Math.round(minutes / 6) / 10;
  return [`${h >= 10 ? Math.round(h) : h}`, h === 1 ? 'hour' : 'hours'];
}

const PART: Record<DayPart, { title: string; when: string }> = {
  morning: { title: 'Early bird', when: 'in the morning' },
  afternoon: { title: 'Afternoon regular', when: 'in the afternoon' },
  evening: { title: 'Evening regular', when: 'in the evening' },
  night: { title: 'Night owl', when: 'late at night' },
};

function Big({ value, unit }: { value: ReactNode; unit: string }) {
  return (
    <p className="wr-in font-serif leading-none font-semibold">
      <span className="num text-[clamp(84px,24vw,168px)] tracking-tight">{value}</span>{' '}
      <span className="text-[clamp(24px,6vw,38px)]">{unit}</span>
    </p>
  );
}

const Lead = ({ children }: { children: ReactNode }) => <p className="wr-in text-lg leading-snug font-medium opacity-85">{children}</p>;
const Note = ({ children }: { children: ReactNode }) => <p className="wr-in mt-5 max-w-md text-[17px] leading-relaxed">{children}</p>;

/** Dòng số liệu: nhãn bên trái, số bên phải. */
function Rows({ rows }: { rows: { label: string; value: ReactNode; pose?: SealPose }[] }) {
  return (
    <dl className="wr-in mt-6 w-full max-w-md divide-y divide-current/15 border-y border-current/15">
      {rows.map(r => (
        <div key={r.label} className="flex items-center gap-3 py-2.5">
          {r.pose && <SealMascot pose={r.pose} size={44} animate={false} />}
          <dt className="flex-1 text-[17px]">{r.label}</dt>
          <dd className="num font-serif text-[26px] leading-none font-semibold">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function buildSlides(s: Store, w: Wrapped, today: string): Slide[] {
  const name = s.profile?.name?.trim() || 'friend';
  const out: Slide[] = [];
  const [time, timeUnit] = timeParts(w.minutes);

  out.push({
    key: 'cover',
    tone: 'night',
    body: (
      <>
        <Lead>{name}, this was your</Lead>
        <p className="wr-in num font-serif text-[clamp(104px,30vw,216px)] leading-[0.95] font-semibold tracking-tight text-[#f7b538]">{w.year}</p>
        <Note>
          {w.firstDay ? `It started on ${longDate(w.firstDay)}. Here is what you have done since.` : 'Every learner starts with a blank page. Here is yours.'}
        </Note>
      </>
    ),
  });

  if (w.minutes > 0) {
    out.push({
      key: 'time',
      tone: 'berry',
      body: (
        <>
          <Lead>You studied for</Lead>
          <Big value={time} unit={timeUnit} />
          <Note>
            {w.activeDays > 0 && `You showed up on ${n(w.activeDays, 'day')}. `}
            {w.longestDay && w.activeDays > 1 && `Your longest was ${longDate(w.longestDay.day)}, with ${n(w.longestDay.minutes, 'minute')}.`}
          </Note>
        </>
      ),
    });
  }

  if (w.streak >= 2) {
    out.push({
      key: 'streak',
      tone: 'frost',
      body: (
        <>
          <div className="wr-in mb-3">
            <Flame lit size={76} />
          </div>
          <Lead>Your longest streak</Lead>
          <Big value={w.streak} unit="days" />
          {w.savedDays > 0 && <Note>Streak Freezes covered {n(w.savedDays, 'day')} when you needed a break.</Note>}
        </>
      ),
    });
  }

  const ses = w.sessions;
  if (ses.listening + ses.reading + ses.writing + ses.speaking > 0) {
    const rows = [
      { label: 'Listening', value: ses.listening, pose: 'listening' as const },
      { label: 'Reading', value: ses.reading, pose: 'reading' as const },
      { label: 'Writing', value: ses.writing, pose: 'writing' as const },
      { label: 'Speaking', value: ses.speaking, pose: 'speaking' as const },
    ].filter(r => r.value > 0);
    out.push({
      key: 'practice',
      tone: 'cream',
      body: (
        <>
          <h2 className="wr-in font-serif text-[clamp(32px,8vw,48px)] leading-tight font-semibold">
            {rows.length === 4 ? 'You practised all four skills' : 'Sessions you finished'}
          </h2>
          <Rows rows={rows} />
          <Note>
            {w.questions > 0 && `You answered ${n(w.questions, 'question')} and got ${w.correct.toLocaleString('en-GB')} right. `}
            {w.essayWords > 0 && `You wrote ${n(w.essayWords, 'word')} of essays.`}
          </Note>
        </>
      ),
    });
  }

  const memory = [
    { label: 'Words saved', value: w.words },
    { label: 'Flashcard reviews', value: w.cards },
    { label: 'Lessons finished', value: w.lessons },
    { label: 'Mistakes cleared for good', value: w.cleared },
  ].filter(r => r.value > 0);
  if (memory.length) {
    out.push({
      key: 'memory',
      tone: 'gold',
      body: (
        <>
          <div className="wr-in mb-2">
            <HedgehogMascot pose="vocab" size={96} />
          </div>
          <h2 className="wr-in font-serif text-[clamp(32px,8vw,48px)] leading-tight font-semibold">Hedgehog kept count</h2>
          <Rows rows={memory} />
        </>
      ),
    });
  }

  if (w.dayPart) {
    out.push({
      key: 'rhythm',
      tone: 'pine',
      body: (
        <>
          <Lead>Your study style</Lead>
          <p className="wr-in mt-1 font-serif text-[clamp(52px,14vw,96px)] leading-[1.02] font-semibold">{PART[w.dayPart].title}</p>
          <Note>
            You finished most sessions {PART[w.dayPart].when}
            {w.weekday !== null && `, and ${WEEKDAY[w.weekday]} was your biggest study day`}.
          </Note>
        </>
      ),
    });
  }

  if (w.bands.length) {
    const up = w.bands.filter(b => b.best > b.first);
    out.push({
      key: 'bands',
      tone: 'frost',
      body: (
        <>
          <h2 className="wr-in font-serif text-[clamp(32px,8vw,48px)] leading-tight font-semibold">
            {w.bands.length === 1 ? 'Your best band' : 'Your best bands'}
          </h2>
          <Rows
            rows={w.bands.map(b => ({
              label: b.skill,
              value: (
                <>
                  {b.best > b.first && <span className="mr-2 text-[17px] opacity-60">{fmtBand(b.first)} →</span>}
                  {fmtBand(b.best)}
                </>
              ),
            }))}
          />
          <Note>
            {up.length > 0
              ? `You moved up in ${up.map(b => b.skill).join(' and ')} since your first result.`
              : 'This is your starting line. Next year you can measure from here.'}
          </Note>
        </>
      ),
    });
  }

  if (w.strongest) {
    const pct = (t: { ok: number; all: number }) => `${Math.round((t.ok / t.all) * 100)}%`;
    out.push({
      key: 'power',
      tone: 'berry',
      body: (
        <>
          <Lead>Your strongest question type</Lead>
          <p className="wr-in mt-1 font-serif text-[clamp(40px,11vw,76px)] leading-[1.05] font-semibold">{w.strongest.type}</p>
          <Note>
            {w.strongest.skill === 'listening' ? 'Listening' : 'Reading'}: {w.strongest.ok} of {w.strongest.all} right ({pct(w.strongest)}).
            {w.nextUp && ` Next one to win over: ${w.nextUp.type}, now at ${pct(w.nextUp)}.`}
          </Note>
        </>
      ),
    });
  }

  const daysLeft = s.profile?.examDate ? daysBetween(today, s.profile.examDate) : null;
  const lesson = w.nextUp ? lessonFor(w.nextUp.skill, w.nextUp.type) : undefined;
  out.push({
    key: 'letter',
    tone: 'night',
    body: (
      <div className="wr-in w-full max-w-lg rounded-2xl bg-[#fdf8ee] p-6 text-ink shadow-[var(--shadow-pop)] sm:p-8">
        <p className="font-serif text-[30px] leading-tight font-semibold">Cố lên, {name}!</p>
        <div className="mt-3 space-y-3 font-serif text-[17px] leading-relaxed">
          {w.empty ? (
            <p>You have not started yet, and that is fine. Ten quiet minutes is enough for a first day.</p>
          ) : (
            <p>
              {w.minutes > 0 ? `You gave IELTS ${time} ${timeUnit} this year` : 'You made a start this year'}
              {w.activeDays > 1 ? `, and you came back on ${w.activeDays} different days. Coming back is the hard part, and you did it.` : '. The first step is the hard part, and you took it.'}
            </p>
          )}
          {daysLeft !== null && daysLeft > 0 ? (
            <p>
              Your exam is {n(daysLeft, 'day')} away and your target is Band {fmtBand(s.profile!.target)}. A short session on most days will use that time
              well.
            </p>
          ) : (
            !w.empty && <p>Next year starts from here, not from zero.</p>
          )}
          <p>Rest tonight. We will be here when you open the book again.</p>
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <p className="font-serif text-[17px] italic">Seal &amp; Hedgehog</p>
          <MascotDuo size={120} mood="done" />
        </div>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <Link href="/" className="btn-primary">
            Back to Today
          </Link>
          {lesson && (
            <Link href={`/skills/${lesson.slug}`} className="btn-ghost">
              Start on {w.nextUp!.type}
            </Link>
          )}
        </div>
      </div>
    ),
  });

  return out;
}

const WEEKDAY = Array.from({ length: 7 }, (_, i) => weekdayName(`2023-01-0${i + 1}`)); // 1/1/2023 là Chủ nhật

export default function WrappedStory() {
  const store = useStore();
  const season = useSeason();
  if (!store) return <MascotLoading character="hedgehog" label="Gathering your year…" className="h-dvh" />;
  if (!season) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <MascotDuo size={170} />
        <h1 className="font-serif text-[30px] leading-tight font-semibold">Your Wrapped opens on 24 December</h1>
        <p className="max-w-sm text-ink-2">Keep studying until then. Every day you add will be in it.</p>
        <Link href="/" className="btn-primary">
          Back to Today
        </Link>
      </main>
    );
  }
  return <Story store={store} year={season.year} />;
}

function Story({ store, year }: { store: Store; year: number }) {
  const slides = useMemo(() => buildSlides(store, computeWrapped(store, year), dayKey()), [store, year]);
  const [at, setAt] = useState(0);
  const i = Math.min(at, slides.length - 1);
  const go = useCallback((by: number) => setAt(x => Math.max(0, Math.min(slides.length - 1, x + by))), [slides.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const slide = slides[i];
  const last = i === slides.length - 1;

  return (
    <main data-event="noel" data-tone={slide.tone} className="wrapped">
      {slide.tone === 'night' && (
        <>
          <WinterScene className="absolute inset-x-0 bottom-0 h-[34dvh] w-full" />
          <Snow count={22} className="absolute inset-0" />
        </>
      )}
      <header className="relative z-10 flex items-center gap-3 px-4 pt-4 sm:px-8">
        <div className="flex flex-1 gap-1.5" role="img" aria-label={`Page ${i + 1} of ${slides.length}`}>
          {slides.map((s, k) => (
            <span key={s.key} className={`h-1 flex-1 rounded-full bg-current transition-opacity ${k <= i ? 'opacity-90' : 'opacity-25'}`} />
          ))}
        </div>
        <Link href="/" className="rounded-full p-1.5 hover:bg-current/10" aria-label="Close Wrapped">
          <X size={20} />
        </Link>
      </header>

      <section key={slide.key} aria-live="polite" className="relative z-[1] flex flex-1 flex-col justify-center px-6 py-6 sm:px-[12vw]">
        {slide.body}
      </section>

      <footer className="relative z-10 flex items-center justify-between px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-8">
        <button type="button" className="wr-nav" onClick={() => go(-1)} disabled={i === 0}>
          <ArrowLeft size={17} /> Back
        </button>
        {!last && (
          <button type="button" className="wr-nav wr-next" onClick={() => go(1)}>
            Next <ArrowRight size={17} />
          </button>
        )}
      </footer>
    </main>
  );
}
