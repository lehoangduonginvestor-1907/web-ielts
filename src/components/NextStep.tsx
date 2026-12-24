import Link from 'next/link';
import { ArrowRight, Compass } from 'lucide-react';
import type { LessonPick } from '@/lib/nextStep';

/** Thẻ cuối trang kết quả Writing/Speaking: một bài học hợp với lỗi vừa rồi và một đề để áp dụng ngay. */
export default function NextStep({ lesson, practice }: { lesson: LessonPick | null; practice: { href: string; title: string; reason: string } | null }) {
  if (!lesson && !practice) return null;
  const items = [
    lesson && {
      href: `/skills/${lesson.lesson.slug}`,
      kind: `${lesson.again ? 'Review the lesson' : 'Learn'} · ${lesson.lesson.minutes} min`,
      title: lesson.lesson.title,
      reason: lesson.reason,
    },
    practice && { ...practice, kind: 'Then practise' },
  ].filter(x => !!x);

  return (
    <section className="card p-5 sm:p-6">
      <h2 className="eyebrow flex items-center gap-1.5 text-accent">
        <Compass size={13} /> Next step
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {items.map(x => (
          <Link key={x.href} href={x.href} className="group rounded-xl border border-line bg-paper/70 p-4 transition-colors hover:border-accent">
            <p className="text-xs font-semibold text-muted">{x.kind}</p>
            <p className="mt-1 font-serif text-[16px] leading-snug font-semibold group-hover:text-accent">{x.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-2">{x.reason}</p>
            <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent">
              Open <ArrowRight size={13} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
