/* Pure helpers: ids, dates, periods, recurrence. No app state in here. */

export const KEY = 'pocketwise.v1';
export const COLORS = ['#2bb673', '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#eab308', '#14b8a6', '#64748b', '#a16207'];
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'CHF', 'CNY', 'MXN', 'BRL', 'SEK', 'NZD', 'SGD', 'MYR', 'AED', 'ZAR'];
export const PERIODS: [string, string][] = [['week', 'This week'], ['month', 'This month'], ['lastmonth', 'Last month'], ['30', 'Last 30 days'], ['year', 'This year'], ['all', 'All time']];
export const PNAME: Record<string, string> = { week: 'last week', month: 'last month', lastmonth: 'prior month', '30': 'prior 30 days', year: 'last year' };
export const WK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

let seq = 0;
/** Unique id that sorts by creation time, so same-day transactions list newest first. */
export const uid = () => Date.now().toString(36) + (seq++ % 1296).toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 5);
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const parseD = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d: string, n: number) => { const x = parseD(d); x.setDate(x.getDate() + n); return iso(x); };
export const longDate = (d: string) => parseD(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
export const shortDate = (d: string) => parseD(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function nextDate(d: string, freq: string): string {
  const x = parseD(d);
  if (freq === 'daily') x.setDate(x.getDate() + 1);
  else if (freq === 'weekly') x.setDate(x.getDate() + 7);
  else if (freq === 'monthly') { const day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + 1); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); }
  else x.setFullYear(x.getFullYear() + 1);
  return iso(x);
}

export function periodRange(p: string): [string, string] {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth();
  switch (p) {
    case 'week': { const d = (n.getDay() + 6) % 7; return [iso(new Date(y, m, n.getDate() - d)), iso(new Date(y, m, n.getDate() - d + 6))]; }
    case 'month': return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
    case 'lastmonth': return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
    case '30': return [iso(new Date(y, m, n.getDate() - 29)), today()];
    case 'year': return [`${y}-01-01`, `${y}-12-31`];
    default: return ['0000-01-01', '9999-12-31'];
  }
}

export function prevRange(p: string): [string, string] | null {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), d = n.getDate();
  switch (p) {
    case 'week': { const dd = (n.getDay() + 6) % 7; return [iso(new Date(y, m, d - dd - 7)), iso(new Date(y, m, d - dd - 1))]; }
    case 'month': return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
    case 'lastmonth': return [iso(new Date(y, m - 2, 1)), iso(new Date(y, m - 1, 0))];
    case '30': return [iso(new Date(y, m, d - 59)), iso(new Date(y, m, d - 30))];
    case 'year': return [`${y - 1}-01-01`, `${y - 1}-12-31`];
    default: return null;
  }
}

export function dayLabel(d: string): string {
  const n = new Date(), t = iso(n), y = iso(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1));
  if (d === t) return 'Today';
  if (d === y) return 'Yesterday';
  return parseD(d).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: parseD(d).getFullYear() === n.getFullYear() ? undefined : 'numeric' });
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x !== '')) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur); if (row.some(x => x !== '')) rows.push(row);
  return rows;
}
export const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function download(name: string, text: string, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
