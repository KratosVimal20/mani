/* Hand-built SVG charts. Each returns an SVG string (rendered with [innerHTML] after bypassing the sanitizer; all text is escaped). */
import { esc } from './util';

type Fmt = (n: number) => string;
export interface Slice { label: string; icon: string; value: number; color: string }

export function donut(data: Slice[], fmt: Fmt, size = 190): string {
  const total = data.reduce((a, d) => a + d.value, 0);
  if (!total) return `<div class="empty">No data</div>`;
  const r = 70, c = 2 * Math.PI * r; let off = 0;
  const arcs = data.map(d => { const len = d.value / total * c; const s = `<circle r="${r}" cx="100" cy="100" fill="none" stroke="${d.color}" stroke-width="30" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${esc(d.label)}: ${esc(fmt(d.value))}</title></circle>`; off += len; return s; }).join('');
  return `<svg viewBox="0 0 200 200" width="${size}" height="${size}">${arcs}<text x="100" y="96" text-anchor="middle" font-size="11" fill="var(--muted)">Total</text><text x="100" y="116" text-anchor="middle" font-size="15" font-weight="700" fill="var(--text)">${esc(fmt(total))}</text></svg>`;
}

export function line(points: { v: number }[], w = 560, h = 160): string {
  if (points.length < 2) return '<div class="empty">Not enough data</div>';
  const vals = points.map(p => p.v), min = Math.min(...vals, 0), max = Math.max(...vals, 1), rg = max - min || 1;
  const xy = points.map((p, i) => [i / (points.length - 1) * w, h - 6 - (p.v - min) / rg * (h - 12)]);
  const d = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-height:220px"><path d="${d} L${w} ${h} L0 ${h}Z" fill="var(--accent-soft)" opacity=".7"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2.5"/></svg>`;
}

export function hatchBars(vals: number[], labels: string[], sel: number, fmt: Fmt, w = 520, h = 140): string {
  const n = vals.length; if (!n) return '<div class="empty">No data</div>';
  const max = Math.max(...vals, 1), bw = w / n, bwid = Math.max(3, Math.min(24, bw * .6)), top = 40, base = top + h, every = n <= 8 ? 1 : Math.ceil(n / 7);
  let s = `<svg viewBox="0 0 ${w} ${base + 24}" width="100%" style="display:block"><defs><pattern id="hp" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="1.4" height="4" fill="var(--hatch)"/></pattern></defs>`;
  vals.forEach((v, i) => {
    const bh = Math.max(6, v / max * h), x = i * bw + (bw - bwid) / 2;
    s += `<rect x="${x.toFixed(1)}" y="${(base - bh).toFixed(1)}" width="${bwid.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${i === sel ? 'var(--ink)' : 'url(#hp)'}"/>`;
    if (i % every === 0 || i === sel) s += `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${base + 16}" text-anchor="middle" font-size="11" fill="${i === sel ? 'var(--text)' : 'var(--muted)'}" font-weight="${i === sel ? 600 : 400}">${esc(labels[i])}</text>`;
  });
  if (sel >= 0 && sel < n) {
    const label = fmt(vals[sel]), bwb = Math.max(64, label.length * 8 + 18), cx = sel * bw + bw / 2, bx = Math.min(Math.max(cx - bwb / 2, 0), w - bwb), by = Math.max(0, base - Math.max(6, vals[sel] / max * h) - 38);
    s += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bwb}" height="28" rx="14" fill="var(--ink)"/><text x="${(bx + bwb / 2).toFixed(1)}" y="${(by + 18).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink-fg)">${esc(label)}</text>`;
  }
  return s + '</svg>';
}

function bez(pts: number[][]): string {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

export function waveChart(exp: number[], inc: number[], labels: string[], sel: number, fmt: Fmt, w = 520, h = 130): string {
  const n = exp.length; if (n < 2) return '<div class="empty">Not enough data yet</div>';
  const max = Math.max(...exp, ...inc, 1), top = 40, base = top + h, every = n <= 8 ? 1 : Math.ceil(n / 7);
  const P = (arr: number[]) => arr.map((v, i) => [i / (n - 1) * w, base - 6 - v / max * (h - 12)]);
  const pe = P(exp), pi = P(inc), [mx, my] = pe[sel] || pe[0];
  let s = `<svg viewBox="0 0 ${w} ${base + 24}" width="100%" style="display:block"><path d="${bez(pi)}" fill="none" stroke="var(--muted)" stroke-width="1.4" opacity=".8"/><path d="${bez(pe)}" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/>`;
  labels.forEach((l, i) => { if (i % every === 0) s += `<text x="${(i / (n - 1) * w).toFixed(1)}" y="${base + 16}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" font-size="11" fill="var(--muted)">${esc(l)}</text>`; });
  const label = fmt(exp[sel] || 0), bwb = Math.max(64, label.length * 8 + 18), bx = Math.min(Math.max(mx - bwb / 2, 0), w - bwb), by = Math.max(0, my - 44);
  s += `<line x1="${mx.toFixed(1)}" x2="${mx.toFixed(1)}" y1="${(by + 28).toFixed(1)}" y2="${base}" stroke="var(--ink)" stroke-width="1.2"/><circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="4.5" fill="var(--ink)" stroke="#fff" stroke-width="2"/>`;
  s += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bwb}" height="28" rx="14" fill="var(--ink)"/><text x="${(bx + bwb / 2).toFixed(1)}" y="${(by + 18).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink-fg)">${esc(label)}</text>`;
  return s + '</svg>';
}

export function gauge(score: number, grade: string): string {
  return `<svg class="gauge" viewBox="0 0 200 118"><path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="var(--soft)" stroke-width="18" stroke-linecap="round" pathLength="100"/><path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="var(--ink)" stroke-width="18" stroke-linecap="round" pathLength="100" stroke-dasharray="${score} 100" ${score ? '' : 'stroke-opacity="0"'}/><text x="100" y="74" text-anchor="middle" font-size="12" fill="var(--muted)">${esc(grade)}</text><text x="100" y="98" text-anchor="middle" font-size="24" font-weight="500" fill="var(--text)">${score}/100</text></svg>`;
}
