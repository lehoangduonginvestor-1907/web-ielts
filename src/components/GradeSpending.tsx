'use client';

import { useEffect, useState } from 'react';

interface Usage {
  paid: boolean;
  budgetUsd: number;
  spentUsd: number;
  byKind: Record<'writing' | 'speaking', { count: number; usd: number }>;
}

const usd = (n: number) => `$${n.toFixed(2)}`;

/** Số tiền chấm bài tự động trong tháng. Không hiện gì khi máy chủ chưa có key trả phí. */
export default function GradeSpending() {
  const [data, setData] = useState<Usage | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    fetch('/api/grade-usage')
      .then(async r => {
        const d = await r.json();
        if (!live) return;
        if (r.ok) setData(d);
        else setErr(d.error ?? '');
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (err) return <p className="mt-4 text-sm text-bad">{err}</p>;
  if (!data?.paid) return null;
  const parts = (['writing', 'speaking'] as const)
    .filter(k => data.byKind[k].count > 0)
    .map(k => {
      const { count, usd: total } = data.byKind[k];
      return `${count} ${k === 'writing' ? 'Writing' : 'Speaking'} (about ${usd(total / count)} each)`;
    });
  return (
    <p className="mt-4 text-sm text-ink-2">
      Paid grading this month: <strong className="num text-ink">{usd(data.spentUsd)}</strong> of <span className="num">{usd(data.budgetUsd)}</span>
      {parts.length > 0 && ` · ${parts.join(', ')}`}. When it runs out, grading switches to the free model.
    </p>
  );
}
