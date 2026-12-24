import { describe, expect, it } from 'vitest';
import { describeSeries, describeTable, lineChart } from './chartSvg';
import { ORIGINAL_PROMPTS } from './writingBank';
import { WRITING_PROMPTS } from './writingPrompts';
import { CATEGORY_LABELS } from './writingScaffolds';

const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

describe('writing prompt bank', () => {
  it('has unique ids and titles', () => {
    expect(new Set(WRITING_PROMPTS.map(p => p.id)).size).toBe(WRITING_PROMPTS.length);
    expect(new Set(WRITING_PROMPTS.map(p => p.title)).size).toBe(WRITING_PROMPTS.length);
  });

  it.each(WRITING_PROMPTS.map(p => [p.id, p] as const))('%s is complete', (_id, p) => {
    expect(CATEGORY_LABELS[p.category]).toBeTruthy();
    expect(p.keyVocab).toHaveLength(4);
    // Bản nháp cũ khớp theo số đoạn, nên khung nào cũng phải đủ 4 bước
    expect(p.scaffold).toHaveLength(4);
    expect(new Set(p.scaffold.map(s => s.id)).size).toBe(4);
    expect(p.scaffold.reduce((n, s) => n + s.minWords, 0)).toBeGreaterThanOrEqual(p.minWords);
    if (p.task === 'task1') {
      expect(p.chartSvg).toMatch(/^<svg [\s\S]*<\/svg>$/);
      expect(p.chartSvg).not.toMatch(/NaN|undefined|Infinity/);
      expect(p.chartSummary).toBeTruthy();
    }
  });

  it.each(WRITING_PROMPTS.map(p => [p.id, p] as const))('%s has a model essay of the right length and shape', (_id, p) => {
    const words = countWords(p.sampleBand7);
    expect(words).toBeGreaterThanOrEqual(p.minWords);
    expect(words).toBeLessThanOrEqual(p.task === 'task1' ? 215 : 310);
    expect(p.sampleBand7.split('\n\n')).toHaveLength(4);
  });

  it('quotes only figures that appear in the data (Task 1 percentages and amounts)', () => {
    for (const p of ORIGINAL_PROMPTS.filter(x => ['w-pie-01', 'w-line-01', 'w-mixed-01', 'w-table-02', 'w-bar-02'].includes(x.id))) {
      const data = p.chartSummary!.replace(/,(?=\d{3})/g, '');
      for (const m of p.sampleBand7.replace(/,(?=\d{3})/g, '').matchAll(/\$(\d+)|(\d+)%/g)) {
        const n = m[1] ?? m[2];
        // Con số tự tính (tổng, hiệu) được phép, nhưng phải nằm trong danh sách này
        const derived = p.id === 'w-pie-01' ? ['40', '20'] : [];
        expect(derived.includes(n) || new RegExp(`\\b${n}\\b`).test(data), `${p.id}: ${m[0]}`).toBe(true);
      }
    }
  });
});

describe('chart helpers', () => {
  const data = { labels: ['2000', '2010'], unit: '%', series: [{ name: 'A & B', values: [10, 25] }] };
  it('describes the same numbers the chart shows', () => {
    expect(describeSeries(data)).toBe('A & B: 2000 10%, 2010 25%.');
    expect(describeTable({ head: ['City', 'Rent', 'Total'], rows: [['X', 820, 1340]] })).toBe('X: Rent 820, Total 1,340.');
  });
  it('escapes names in the SVG', () => {
    const svg = lineChart({ title: 'T <1>', ...data, yMax: 30, yStep: 10, yTitle: '%' });
    expect(svg).toContain('A &amp; B');
    expect(svg).toContain('T &lt;1&gt;');
  });
});
