// Vẽ biểu đồ Task 1 thành chuỗi SVG tĩnh từ số liệu. Bản tóm tắt gửi cho Gemini (chartSummary) lấy từ cùng số liệu đó
// (describeSeries/describeTable), nên hình người học nhìn và số người chấm dùng không bao giờ lệch nhau.

const WIDTH = 680;
const INK = '#3b2e28';
const INK_2 = '#5c4b43';
const GRID = '#eadcd0';
const AXIS = '#8c7a70';
const EDGE = '#d8c5b4';

/** Thứ tự cố định, đã kiểm tra phân biệt được khi mù màu và đủ tương phản trên nền trắng. */
export const SERIES_COLORS = ['#00724c', '#e56a45', '#2f7fc1', '#a97a08', '#7d4fa3'];

export interface Series {
  name: string;
  values: number[];
}
export interface SeriesData {
  labels: string[];
  series: Series[];
  unit?: string;
}
export interface TableData {
  head: string[];
  rows: (string | number)[][];
  /** Độ rộng tương đối của từng cột; mặc định cột đầu rộng gấp rưỡi. */
  widths?: number[];
}
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (n: number) => Math.round(n * 10) / 10;
export const fmtNumber = (n: number) => n.toLocaleString('en-GB');

function text(x: number, y: number, s: string, o: { size?: number; anchor?: 'start' | 'middle' | 'end'; bold?: boolean; fill?: string } = {}): string {
  const { size = 11, anchor = 'start', bold, fill = INK } = o;
  return `<text x="${r1(x)}" y="${r1(y)}" font-size="${size}" text-anchor="${anchor}"${bold ? ' font-weight="700"' : ''} fill="${fill}">${esc(s)}</text>`;
}

/** Khung chung: nền kem, tiêu đề, một hoặc nhiều ô trắng. */
export function frame(title: string, height: number, body: string): string {
  return `<svg viewBox="0 0 ${WIDTH} ${height}" xmlns="http://www.w3.org/2000/svg" font-family="system-ui, sans-serif" role="img" aria-label="${esc(title)}"><rect width="${WIDTH}" height="${height}" fill="#faf5ee" rx="8"/>${text(WIDTH / 2, 24, title, { size: 13, anchor: 'middle', bold: true })}${body}</svg>`;
}

const card = (b: Box) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#fff" stroke="${EDGE}" rx="6"/>`;

/** Dấu điểm: mỗi đường một hình khác nhau để không chỉ dựa vào màu. */
function marker(i: number, x: number, y: number): string {
  const c = SERIES_COLORS[i];
  const ring = 'stroke="#fff" stroke-width="1.5"';
  const [px, py] = [r1(x), r1(y)];
  if (i === 1) return `<rect x="${r1(x - 4)}" y="${r1(y - 4)}" width="8" height="8" fill="${c}" ${ring}/>`;
  if (i === 2) return `<path d="M${px} ${r1(y - 5.5)} L${r1(x + 5)} ${r1(y + 4)} L${r1(x - 5)} ${r1(y + 4)} Z" fill="${c}" ${ring}/>`;
  if (i === 3) return `<path d="M${px} ${r1(y - 5.5)} L${r1(x + 5.5)} ${py} L${px} ${r1(y + 5.5)} L${r1(x - 5.5)} ${py} Z" fill="${c}" ${ring}/>`;
  return `<circle cx="${px}" cy="${py}" r="4.5" fill="${c}" ${ring}/>`;
}

const textWidth = (s: string, size = 11) => s.length * size * 0.56;

/** Chú giải nằm giữa hàng. */
function legend(cx: number, y: number, names: string[], kind: 'line' | 'fill'): string {
  const key = kind === 'line' ? 26 : 12;
  const widths = names.map(n => key + 6 + textWidth(n) + 18);
  let x = cx - (widths.reduce((a, b) => a + b, 0) - 18) / 2;
  return names
    .map((n, i) => {
      const mark =
        kind === 'line'
          ? `<line x1="${r1(x)}" y1="${y - 4}" x2="${r1(x + 26)}" y2="${y - 4}" stroke="${SERIES_COLORS[i]}" stroke-width="2.5"/>${marker(i, x + 13, y - 4)}`
          : `<rect x="${r1(x)}" y="${y - 10}" width="12" height="12" rx="2" fill="${SERIES_COLORS[i]}"/>`;
      const out = mark + text(x + key + 6, y, n);
      x += widths[i];
      return out;
    })
    .join('');
}

function yAxis(b: Box, yMax: number, yStep: number, unit: string): string {
  let out = '';
  for (let v = 0; v <= yMax + 1e-9; v += yStep) {
    const y = r1(b.y + b.h - (v / yMax) * b.h);
    out += `<line x1="${b.x}" y1="${y}" x2="${b.x + b.w}" y2="${y}" stroke="${v === 0 ? AXIS : GRID}" stroke-width="1"/>`;
    out += text(b.x - 8, y + 4, `${fmtNumber(v)}${unit}`, { size: 10.5, anchor: 'end', fill: INK_2 });
  }
  return out;
}

interface AxisOptions {
  yMax: number;
  yStep: number;
  yTitle: string;
}

export function lineChart(o: SeriesData & AxisOptions & { title: string; /** vị trí nhãn bắt đầu là dự báo */ projectedFrom?: number }): string {
  const height = 330;
  const outer = { x: 24, y: 38, w: 632, h: height - 56 };
  const plot = { x: 78, y: 92, w: 548, h: 186 };
  const n = o.labels.length;
  const px = (i: number) => plot.x + 20 + (i / (n - 1)) * (plot.w - 40);
  const py = (v: number) => plot.y + plot.h - (v / o.yMax) * plot.h;
  let body = card(outer) + text(plot.x - 40, 80, o.yTitle, { size: 10.5, fill: INK_2 });
  body += legend(WIDTH / 2, 60, o.series.map(s => s.name), 'line');
  if (o.projectedFrom !== undefined) {
    const x = r1((px(o.projectedFrom - 1) + px(o.projectedFrom)) / 2);
    body += `<rect x="${x}" y="${plot.y}" width="${r1(plot.x + plot.w - x)}" height="${plot.h}" fill="#f6eee4"/>`;
    body += text((x + plot.x + plot.w) / 2, plot.y + 13, 'Projected', { size: 10.5, anchor: 'middle', fill: INK_2 });
  }
  body += yAxis(plot, o.yMax, o.yStep, o.unit ?? '');
  body += o.labels.map((l, i) => text(px(i), plot.y + plot.h + 18, l, { anchor: 'middle' })).join('');
  for (const [i, s] of o.series.entries()) {
    const pts = s.values.map((v, k) => `${r1(px(k))},${r1(py(v))}`).join(' ');
    body += `<polyline fill="none" stroke="${SERIES_COLORS[i]}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/>`;
  }
  for (const [i, s] of o.series.entries()) body += s.values.map((v, k) => marker(i, px(k), py(v))).join('');
  return frame(o.title, height, body);
}

/** Cột nhóm vẽ trong một ô; dùng riêng (columnChart) hoặc đặt cạnh một bảng (columnsAndTable). */
function columnsPanel(outer: Box, o: SeriesData & AxisOptions & { heading?: string }): string {
  const top = o.heading ? 20 : 0;
  const plot = { x: outer.x + 48, y: outer.y + 58 + top, w: outer.w - 64, h: outer.h - 92 - top };
  let body = card(outer);
  if (o.heading) body += text(outer.x + outer.w / 2, outer.y + 20, o.heading, { size: 11.5, anchor: 'middle', bold: true });
  if (o.series.length > 1) body += legend(outer.x + outer.w / 2, outer.y + 22 + top, o.series.map(s => s.name), 'fill');
  body += text(outer.x + 14, outer.y + 44 + top, o.yTitle, { size: 10.5, fill: INK_2 });
  body += yAxis(plot, o.yMax, o.yStep, o.unit ?? '');
  const slot = plot.w / o.labels.length;
  const k = o.series.length;
  const bw = Math.min(24, (slot * 0.78 - 2 * (k - 1)) / k);
  const total = bw * k + 2 * (k - 1);
  o.labels.forEach((l, g) => {
    const x0 = plot.x + slot * g + (slot - total) / 2;
    o.series.forEach((s, i) => {
      const h = (s.values[g] / o.yMax) * plot.h;
      const x = r1(x0 + i * (bw + 2));
      const y = r1(plot.y + plot.h - h);
      const rr = Math.min(4, h);
      const x2 = r1(x + bw);
      const base = plot.y + plot.h;
      body += `<path d="M${x} ${base} L${x} ${r1(y + rr)} Q${x} ${y} ${r1(x + rr)} ${y} L${r1(x2 - rr)} ${y} Q${x2} ${y} ${x2} ${r1(y + rr)} L${x2} ${base} Z" fill="${SERIES_COLORS[i]}"/>`;
      body += text(x + bw / 2, y - 4, fmtNumber(s.values[g]), { size: 10, anchor: 'middle', fill: INK_2 });
    });
    body += text(plot.x + slot * (g + 0.5), plot.y + plot.h + 18, l, { anchor: 'middle' });
  });
  return body;
}

export function columnChart(o: SeriesData & AxisOptions & { title: string }): string {
  const height = 330;
  return frame(o.title, height, columnsPanel({ x: 24, y: 38, w: 632, h: height - 56 }, o));
}

function tablePanel(outer: Box, t: TableData & { heading?: string }): string {
  const top = t.heading ? 32 : 0;
  const widths = t.widths ?? t.head.map((_, i) => (i === 0 ? 1.5 : 1));
  const sum = widths.reduce((a, b) => a + b, 0);
  const left = widths.map((_, i) => outer.x + (widths.slice(0, i).reduce((a, b) => a + b, 0) / sum) * outer.w);
  const rowH = (outer.h - top) / (t.rows.length + 1);
  const cell = (i: number, y: number, s: string, bold: boolean, fill?: string) => {
    const w = (widths[i] / sum) * outer.w;
    return i === 0 ? text(left[0] + 14, y, s, { size: 11.5, bold, fill }) : text(left[i] + w / 2, y, s, { size: 11.5, anchor: 'middle', bold, fill });
  };
  let body = card(outer);
  if (t.heading) body += text(outer.x + outer.w / 2, outer.y + 20, t.heading, { size: 11.5, anchor: 'middle', bold: true });
  body += `<rect x="${outer.x + 1}" y="${r1(outer.y + top + 1)}" width="${outer.w - 2}" height="${r1(rowH - 1)}" fill="#dff0eb"/>`;
  body += t.head.map((h, i) => cell(i, outer.y + top + rowH / 2 + 4, h, true, '#246353')).join('');
  t.rows.forEach((row, r) => {
    const y = outer.y + top + rowH * (r + 1);
    if (r > 0) body += `<line x1="${outer.x + 10}" y1="${r1(y)}" x2="${outer.x + outer.w - 10}" y2="${r1(y)}" stroke="${GRID}"/>`;
    body += row.map((v, i) => cell(i, y + rowH / 2 + 4, typeof v === 'number' ? fmtNumber(v) : v, i === 0)).join('');
  });
  return body;
}

export function tableChart(o: TableData & { title: string }): string {
  const h = 36 * (o.rows.length + 1);
  return frame(o.title, h + 60, tablePanel({ x: 24, y: 40, w: 632, h }, o));
}

export function columnsAndTable(o: { title: string; chart: SeriesData & AxisOptions & { heading: string }; table: TableData & { heading: string } }): string {
  const height = 330;
  return frame(
    o.title,
    height,
    columnsPanel({ x: 16, y: 38, w: 322, h: height - 56 }, o.chart) + tablePanel({ x: 348, y: 38, w: 316, h: height - 56 }, o.table),
  );
}

/** Mỗi phần tử của `series` là một hình tròn; `labels` là các phần của hình. */
export function pieCharts(o: SeriesData & { title: string }): string {
  const height = 330;
  const outer = { x: 24, y: 38, w: 632, h: height - 56 };
  const r = 78;
  let body = card(outer);
  o.series.forEach((pie, p) => {
    const cx = outer.x + (outer.w / o.series.length) * (p + 0.5);
    const cy = 172;
    const sum = pie.values.reduce((a, b) => a + b, 0);
    let a0 = -Math.PI / 2;
    body += text(cx, 62, pie.name, { size: 13, anchor: 'middle', bold: true });
    pie.values.forEach((v, i) => {
      const a1 = a0 + (v / sum) * Math.PI * 2;
      const at = (a: number, rad: number) => `${r1(cx + Math.cos(a) * rad)} ${r1(cy + Math.sin(a) * rad)}`;
      body += `<path d="M${r1(cx)} ${cy} L${at(a0, r)} A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${at(a1, r)} Z" fill="${SERIES_COLORS[i]}" stroke="#fff" stroke-width="2"/>`;
      const mid = (a0 + a1) / 2;
      body += text(cx + Math.cos(mid) * (r + 17), cy + Math.sin(mid) * (r + 14) + 4, `${v}${o.unit ?? ''}`, { size: 11.5, anchor: 'middle', bold: true });
      a0 = a1;
    });
  });
  body += legend(WIDTH / 2, 296, o.labels, 'fill');
  return frame(o.title, height, body);
}

/** Sơ đồ các bước: hàng trên trái → phải, hàng dưới phải → trái. `loop` nối bước cuối về bước đầu. `extra` là phần vẽ thêm. */
export function flowDiagram(o: { title: string; steps: string[][]; perRow: number; loop?: boolean; extra?: string }): string {
  const boxH = 76;
  const gap = 30;
  const w = (WIDTH - 50 - gap * (o.perRow - 1)) / o.perRow;
  const rowY = [52, 184];
  const pos = o.steps.map((_, i) => {
    const row = Math.floor(i / o.perRow);
    const col = row === 0 ? i : o.perRow - 1 - (i - o.perRow);
    return { x: 25 + col * (w + gap), y: rowY[row] };
  });
  const arrow = (x1: number, y1: number, x2: number, y2: number) => {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const wing = (d: number) => `${r1(x2 - 8 * Math.cos(a + d))} ${r1(y2 - 8 * Math.sin(a + d))}`;
    return `<path d="M${r1(x1)} ${r1(y1)} L${r1(x2)} ${r1(y2)} M${wing(0.5)} L${r1(x2)} ${r1(y2)} L${wing(-0.5)}" fill="none" stroke="#e56a45" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  };
  let body = '';
  o.steps.forEach((lines, i) => {
    const { x, y } = pos[i];
    body += `<rect x="${r1(x)}" y="${y}" width="${r1(w)}" height="${boxH}" rx="8" fill="#fff" stroke="#00724c" stroke-width="1.5"/>`;
    const start = y + boxH / 2 - ((lines.length - 1) * 15) / 2 + 4;
    body += lines.map((l, k) => text(x + w / 2, start + k * 15, k === 0 ? `${i + 1}. ${l}` : l, { anchor: 'middle', bold: k === 0 })).join('');
    const next = pos[i + 1];
    if (!next) return;
    if (next.y === y) {
      const right = next.x > x;
      body += right ? arrow(x + w + 4, y + boxH / 2, next.x - 4, y + boxH / 2) : arrow(x - 4, y + boxH / 2, next.x + w + 4, y + boxH / 2);
    } else {
      body += arrow(x + w / 2, y + boxH + 4, x + w / 2, next.y - 4);
    }
  });
  if (o.loop) {
    const last = pos[pos.length - 1];
    body += arrow(last.x + w / 2, last.y - 4, last.x + w / 2, pos[0].y + boxH + 4);
  }
  return frame(o.title, 320, body + (o.extra ?? ''));
}

export function describeSeries({ labels, series, unit = '' }: SeriesData): string {
  return series.map(s => `${s.name}: ${labels.map((l, i) => `${l} ${fmtNumber(s.values[i])}${unit}`).join(', ')}.`).join(' ');
}

export function describeTable({ head, rows }: TableData): string {
  return rows
    .map(r => `${r[0]}: ${r.slice(1).map((v, i) => `${head[i + 1]} ${typeof v === 'number' ? fmtNumber(v) : v}`).join(', ')}.`)
    .join(' ');
}
